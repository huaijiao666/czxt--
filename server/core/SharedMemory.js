/**
 * SharedMemory - 共享内存管理
 * ================================
 * 使用 SharedArrayBuffer 实现进程间共享内存
 * 
 * 内存布局 (总计 640 bytes):
 * - 控制区: 128 bytes (锁、状态等)
 * - 数据区: 8 页 × 64 bytes = 512 bytes
 */

import {
  BUFFER_PAGE_COUNT,
  BUFFER_PAGE_SIZE,
  BLOCK_SIZE
} from './constants.js';

// ============ 共享内存布局常量 ============

// 控制区偏移 (前 128 bytes)
export const CTRL_SIZE = 128;

// 锁数组偏移 (8 个锁，每个 4 bytes = 32 bytes)
export const LOCK_OFFSET = 0;
export const LOCK_SIZE = 4;  // Int32

// 页状态数组偏移 (8 个状态，每个 4 bytes = 32 bytes)
// 状态: 0=空闲, 1=干净, 2=脏
export const PAGE_STATUS_OFFSET = 32;

// 页对应的块索引数组 (8 个，每个 4 bytes = 32 bytes)
export const PAGE_BLOCK_OFFSET = 64;

// 页所属进程ID数组 (8 个，每个 4 bytes = 32 bytes)
export const PAGE_OWNER_OFFSET = 96;

// 数据区偏移
export const DATA_OFFSET = CTRL_SIZE;

// 页状态常量
export const PAGE_EMPTY = 0;
export const PAGE_CLEAN = 1;
export const PAGE_DIRTY = 2;

// 锁状态常量
export const UNLOCKED = 0;
export const LOCKED = 1;

/**
 * SharedMemory 类
 * 管理共享内存的创建和基本操作
 */
export class SharedMemory {
  constructor() {
    // 总大小: 控制区 + 数据区
    this.totalSize = CTRL_SIZE + (BUFFER_PAGE_COUNT * BUFFER_PAGE_SIZE);
    
    // 创建 SharedArrayBuffer
    this.buffer = new SharedArrayBuffer(this.totalSize);
    
    // 创建各种视图
    this.int32View = new Int32Array(this.buffer, 0, CTRL_SIZE / 4);
    this.dataView = new Uint8Array(this.buffer, DATA_OFFSET);
    
    // 初始化控制区
    this.init();
  }

  /**
   * 初始化共享内存
   */
  init() {
    // 初始化所有锁为未锁定
    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      this.setLock(i, UNLOCKED);
      this.setPageStatus(i, PAGE_EMPTY);
      this.setPageBlock(i, -1);
      this.setPageOwner(i, -1);
    }
    console.log(`🧠 共享内存初始化完成 (${this.totalSize} bytes, ${BUFFER_PAGE_COUNT} 页)`);
  }

  /**
   * 获取共享缓冲区 (用于传递给 Worker)
   */
  getBuffer() {
    return this.buffer;
  }

  // ============ 锁操作 ============

  /**
   * 获取锁的索引位置 (Int32Array)
   */
  getLockIndex(pageIndex) {
    return (LOCK_OFFSET / 4) + pageIndex;
  }

  /**
   * 设置锁状态
   */
  setLock(pageIndex, value) {
    const idx = this.getLockIndex(pageIndex);
    Atomics.store(this.int32View, idx, value);
  }

  /**
   * 获取锁状态
   */
  getLock(pageIndex) {
    const idx = this.getLockIndex(pageIndex);
    return Atomics.load(this.int32View, idx);
  }

  /**
   * 尝试获取锁 (非阻塞)
   */
  tryLock(pageIndex) {
    const idx = this.getLockIndex(pageIndex);
    const oldValue = Atomics.compareExchange(this.int32View, idx, UNLOCKED, LOCKED);
    return oldValue === UNLOCKED;
  }

  /**
   * 释放锁
   */
  unlock(pageIndex) {
    const idx = this.getLockIndex(pageIndex);
    Atomics.store(this.int32View, idx, UNLOCKED);
    // 通知等待的线程
    Atomics.notify(this.int32View, idx, 1);
  }

  /**
   * 等待锁释放 (阻塞) - 用于 Worker
   */
  waitForLock(pageIndex, timeout = 1000) {
    const idx = this.getLockIndex(pageIndex);
    // 如果锁是 LOCKED 状态，等待
    const result = Atomics.wait(this.int32View, idx, LOCKED, timeout);
    return result;  // 'ok', 'not-equal', 'timed-out'
  }

  // ============ 页状态操作 ============

  /**
   * 获取页状态索引位置
   */
  getStatusIndex(pageIndex) {
    return (PAGE_STATUS_OFFSET / 4) + pageIndex;
  }

  /**
   * 设置页状态
   */
  setPageStatus(pageIndex, status) {
    const idx = this.getStatusIndex(pageIndex);
    Atomics.store(this.int32View, idx, status);
  }

  /**
   * 获取页状态
   */
  getPageStatus(pageIndex) {
    const idx = this.getStatusIndex(pageIndex);
    return Atomics.load(this.int32View, idx);
  }

  // ============ 页块映射操作 ============

  /**
   * 获取页块映射索引位置
   */
  getBlockIndex(pageIndex) {
    return (PAGE_BLOCK_OFFSET / 4) + pageIndex;
  }

  /**
   * 设置页对应的磁盘块索引
   */
  setPageBlock(pageIndex, blockIndex) {
    const idx = this.getBlockIndex(pageIndex);
    Atomics.store(this.int32View, idx, blockIndex);
  }

  /**
   * 获取页对应的磁盘块索引
   */
  getPageBlock(pageIndex) {
    const idx = this.getBlockIndex(pageIndex);
    return Atomics.load(this.int32View, idx);
  }

  // ============ 页所属进程操作 ============

  /**
   * 获取页所属进程索引位置
   */
  getOwnerIndex(pageIndex) {
    return (PAGE_OWNER_OFFSET / 4) + pageIndex;
  }

  /**
   * 设置页所属进程
   */
  setPageOwner(pageIndex, processId) {
    const idx = this.getOwnerIndex(pageIndex);
    Atomics.store(this.int32View, idx, processId);
  }

  /**
   * 获取页所属进程
   */
  getPageOwner(pageIndex) {
    const idx = this.getOwnerIndex(pageIndex);
    return Atomics.load(this.int32View, idx);
  }

  // ============ 数据操作 ============

  /**
   * 获取页数据的起始偏移
   */
  getPageDataOffset(pageIndex) {
    return pageIndex * BUFFER_PAGE_SIZE;
  }

  /**
   * 读取页数据
   */
  readPage(pageIndex) {
    const offset = this.getPageDataOffset(pageIndex);
    return this.dataView.slice(offset, offset + BUFFER_PAGE_SIZE);
  }

  /**
   * 写入页数据
   */
  writePage(pageIndex, data) {
    const offset = this.getPageDataOffset(pageIndex);
    const buffer = data instanceof Uint8Array ? data : new Uint8Array(data);
    
    // 复制数据到共享内存
    for (let i = 0; i < Math.min(buffer.length, BUFFER_PAGE_SIZE); i++) {
      this.dataView[offset + i] = buffer[i];
    }
  }

  /**
   * 清空页数据
   */
  clearPage(pageIndex) {
    const offset = this.getPageDataOffset(pageIndex);
    for (let i = 0; i < BUFFER_PAGE_SIZE; i++) {
      this.dataView[offset + i] = 0;
    }
  }

  // ============ 状态查询 ============

  /**
   * 获取所有页的状态信息 (用于可视化)
   */
  getAllPageStatus() {
    const pages = [];
    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      pages.push({
        id: i,
        status: this.getPageStatus(i) === PAGE_EMPTY ? 'empty' 
              : this.getPageStatus(i) === PAGE_CLEAN ? 'clean' : 'dirty',
        blockIndex: this.getPageBlock(i),
        processId: this.getPageOwner(i),
        dirty: this.getPageStatus(i) === PAGE_DIRTY,
        locked: this.getLock(i) === LOCKED
      });
    }
    return pages;
  }

  /**
   * 查找空闲页
   */
  findFreePage() {
    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      if (this.getPageStatus(i) === PAGE_EMPTY) {
        return i;
      }
    }
    return -1;
  }

  /**
   * 查找缓存了指定块的页
   */
  findPageByBlock(blockIndex) {
    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      if (this.getPageBlock(i) === blockIndex && this.getPageStatus(i) !== PAGE_EMPTY) {
        return i;
      }
    }
    return -1;
  }
}

export default SharedMemory;

