/**
 * BufferManager - 缓冲区管理器
 * ================================
 * 管理内存缓冲区与磁盘之间的数据交换
 * 实现 LRU (最近最少使用) 替换算法
 */

import {
  BUFFER_PAGE_COUNT,
  BUFFER_PAGE_SIZE
} from './constants.js';

import {
  PAGE_EMPTY,
  PAGE_CLEAN,
  PAGE_DIRTY,
  LOCKED,
  UNLOCKED
} from './SharedMemory.js';

export class BufferManager {
  constructor(sharedMemory, diskManager) {
    this.sharedMem = sharedMemory;
    this.disk = diskManager;
    
    // LRU 访问记录 (页索引 -> 访问时间戳)
    this.accessTime = new Map();
    
    // 初始化访问时间
    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      this.accessTime.set(i, 0);
    }
    
    console.log('📦 缓冲区管理器初始化完成');
  }

  /**
   * 更新页的访问时间 (用于 LRU)
   */
  touch(pageIndex) {
    this.accessTime.set(pageIndex, Date.now());
  }

  /**
   * 查找 LRU 页 (最近最少使用的页)
   */
  findLRUPage() {
    let minTime = Infinity;
    let lruPage = 0;

    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      // 跳过空闲页和被锁定的页
      if (this.sharedMem.getPageStatus(i) === PAGE_EMPTY) {
        continue;
      }
      if (this.sharedMem.getLock(i) === LOCKED) {
        continue;
      }

      const accessTime = this.accessTime.get(i) || 0;
      if (accessTime < minTime) {
        minTime = accessTime;
        lruPage = i;
      }
    }

    return lruPage;
  }

  /**
   * 从磁盘读取块到缓冲区
   * @param {number} blockIndex - 磁盘块索引
   * @param {number} processId - 请求的进程ID
   * @returns {number} 分配的页索引，-1 表示失败
   */
  async loadBlock(blockIndex, processId = -1) {
    // 1. 检查块是否已在缓冲区中
    let pageIndex = this.sharedMem.findPageByBlock(blockIndex);
    
    if (pageIndex !== -1) {
      // 块已缓存，更新访问时间
      this.touch(pageIndex);
      console.log(`📖 缓冲区命中: Block ${blockIndex} -> Page ${pageIndex}`);
      return pageIndex;
    }

    // 2. 查找空闲页
    pageIndex = this.sharedMem.findFreePage();

    // 3. 如果没有空闲页，使用 LRU 替换
    if (pageIndex === -1) {
      pageIndex = this.findLRUPage();
      console.log(`🔄 LRU 替换: 选择 Page ${pageIndex}`);
      
      // 如果是脏页，先写回磁盘
      if (this.sharedMem.getPageStatus(pageIndex) === PAGE_DIRTY) {
        await this.flushPage(pageIndex);
      }
    }

    // 4. 尝试获取锁
    if (!this.sharedMem.tryLock(pageIndex)) {
      console.log(`⏳ 等待锁: Page ${pageIndex}`);
      // 等待锁释放 (最多 1 秒)
      // 注意: 在主线程中不能使用 Atomics.wait()
      // 这里使用轮询方式
      let retries = 100;
      while (!this.sharedMem.tryLock(pageIndex) && retries > 0) {
        await new Promise(resolve => setTimeout(resolve, 10));
        retries--;
      }
      if (retries === 0) {
        console.error(`❌ 获取锁超时: Page ${pageIndex}`);
        return -1;
      }
    }

    try {
      // 5. 从磁盘读取数据
      const blockData = await this.disk.readBlock(blockIndex);
      
      // 6. 写入共享内存
      this.sharedMem.writePage(pageIndex, blockData);
      this.sharedMem.setPageStatus(pageIndex, PAGE_CLEAN);
      this.sharedMem.setPageBlock(pageIndex, blockIndex);
      this.sharedMem.setPageOwner(pageIndex, processId);
      
      // 7. 更新访问时间
      this.touch(pageIndex);
      
      console.log(`📥 加载块: Block ${blockIndex} -> Page ${pageIndex}`);
      
      return pageIndex;
    } finally {
      // 8. 释放锁
      this.sharedMem.unlock(pageIndex);
    }
  }

  /**
   * 写入数据到缓冲区
   * @param {number} blockIndex - 目标磁盘块索引
   * @param {Buffer|Uint8Array} data - 要写入的数据
   * @param {number} processId - 写入的进程ID
   */
  async writeBlock(blockIndex, data, processId = -1) {
    // 1. 查找或分配页
    let pageIndex = this.sharedMem.findPageByBlock(blockIndex);
    
    if (pageIndex === -1) {
      // 需要分配新页
      pageIndex = this.sharedMem.findFreePage();
      
      if (pageIndex === -1) {
        // LRU 替换
        pageIndex = this.findLRUPage();
        if (this.sharedMem.getPageStatus(pageIndex) === PAGE_DIRTY) {
          await this.flushPage(pageIndex);
        }
      }
    }

    // 2. 获取锁
    if (!this.sharedMem.tryLock(pageIndex)) {
      let retries = 100;
      while (!this.sharedMem.tryLock(pageIndex) && retries > 0) {
        await new Promise(resolve => setTimeout(resolve, 10));
        retries--;
      }
      if (retries === 0) {
        console.error(`❌ 获取锁超时: Page ${pageIndex}`);
        return false;
      }
    }

    try {
      // 3. 写入数据到共享内存
      this.sharedMem.writePage(pageIndex, data);
      this.sharedMem.setPageStatus(pageIndex, PAGE_DIRTY);
      this.sharedMem.setPageBlock(pageIndex, blockIndex);
      this.sharedMem.setPageOwner(pageIndex, processId);
      
      // 4. 更新访问时间
      this.touch(pageIndex);
      
      console.log(`📝 写入缓冲: Block ${blockIndex} -> Page ${pageIndex} (Dirty)`);
      
      return true;
    } finally {
      this.sharedMem.unlock(pageIndex);
    }
  }

  /**
   * 将脏页写回磁盘
   * @param {number} pageIndex - 页索引
   */
  async flushPage(pageIndex) {
    const status = this.sharedMem.getPageStatus(pageIndex);
    
    if (status !== PAGE_DIRTY) {
      return true;  // 不需要写回
    }

    const blockIndex = this.sharedMem.getPageBlock(pageIndex);
    if (blockIndex < 0) {
      return false;
    }

    // 获取锁
    if (!this.sharedMem.tryLock(pageIndex)) {
      let retries = 100;
      while (!this.sharedMem.tryLock(pageIndex) && retries > 0) {
        await new Promise(resolve => setTimeout(resolve, 10));
        retries--;
      }
      if (retries === 0) {
        return false;
      }
    }

    try {
      // 读取页数据
      const pageData = this.sharedMem.readPage(pageIndex);
      
      // 写入磁盘
      await this.disk.writeBlock(blockIndex, Buffer.from(pageData));
      
      // 更新状态为干净
      this.sharedMem.setPageStatus(pageIndex, PAGE_CLEAN);
      
      console.log(`💾 写回磁盘: Page ${pageIndex} -> Block ${blockIndex}`);
      
      return true;
    } finally {
      this.sharedMem.unlock(pageIndex);
    }
  }

  /**
   * 将所有脏页写回磁盘
   */
  async flushAll() {
    console.log('💾 正在刷新所有脏页...');
    
    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      await this.flushPage(i);
    }
    
    console.log('✅ 所有脏页已写回磁盘');
  }

  /**
   * 释放指定页
   * @param {number} pageIndex - 页索引
   */
  async releasePage(pageIndex) {
    // 如果是脏页，先写回
    if (this.sharedMem.getPageStatus(pageIndex) === PAGE_DIRTY) {
      await this.flushPage(pageIndex);
    }

    // 清空页
    this.sharedMem.clearPage(pageIndex);
    this.sharedMem.setPageStatus(pageIndex, PAGE_EMPTY);
    this.sharedMem.setPageBlock(pageIndex, -1);
    this.sharedMem.setPageOwner(pageIndex, -1);
    this.accessTime.set(pageIndex, 0);

    console.log(`🗑️ 释放页: Page ${pageIndex}`);
  }

  /**
   * 释放指定进程的所有页
   * @param {number} processId - 进程ID
   */
  async releaseProcessPages(processId) {
    for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
      if (this.sharedMem.getPageOwner(i) === processId) {
        await this.releasePage(i);
      }
    }
  }

  /**
   * 获取缓冲区状态 (用于可视化)
   */
  getStatus() {
    const pages = this.sharedMem.getAllPageStatus();
    
    // 添加 LRU 排序信息
    const sortedByAccess = [...pages]
      .filter(p => p.status !== 'empty')
      .sort((a, b) => (this.accessTime.get(a.id) || 0) - (this.accessTime.get(b.id) || 0));
    
    const lruOrder = sortedByAccess.map(p => p.id);

    return {
      pages: pages,
      lruOrder: lruOrder,
      freePages: pages.filter(p => p.status === 'empty').length,
      dirtyPages: pages.filter(p => p.dirty).length,
      usedPages: pages.filter(p => p.status !== 'empty').length
    };
  }
}

export default BufferManager;

