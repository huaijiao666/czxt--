/**
 * DiskManager - 磁盘管理器
 * ================================
 * 负责虚拟磁盘文件的底层 I/O 操作
 * 使用 Node.js fs.promises 实现非阻塞 I/O
 */

import fs from 'fs/promises';
import { existsSync, mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BLOCK_SIZE,
  BLOCK_COUNT,
  DISK_SIZE,
  SUPERBLOCK_INDEX,
  BITMAP_START,
  BITMAP_BLOCKS,
  INODE_START,
  INODE_COUNT,
  DATA_START,
  DATA_BLOCKS,
  MAGIC_NUMBER,
  FS_VERSION
} from './constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class DiskManager {
  constructor(diskPath = null) {
    // 默认磁盘文件路径
    this.diskPath = diskPath || path.join(__dirname, '..', 'data', 'virtual_disk.bin');
    this.fileHandle = null;
    this.initialized = false;
  }

  /**
   * 初始化磁盘管理器
   * 如果磁盘文件不存在，则创建并格式化
   */
  async init() {
    // 确保 data 目录存在
    const dataDir = path.dirname(this.diskPath);
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }

    // 检查磁盘文件是否存在
    const diskExists = existsSync(this.diskPath);

    if (!diskExists) {
      // 创建新的虚拟磁盘文件
      console.log('📀 创建新的虚拟磁盘文件...');
      await this.createDisk();
      await this.formatDisk();
    } else {
      // 验证现有磁盘
      console.log('📀 加载现有虚拟磁盘...');
      const isValid = await this.validateDisk();
      if (!isValid) {
        console.log('⚠️ 磁盘格式无效，重新格式化...');
        await this.formatDisk();
      }
    }

    this.initialized = true;
    console.log(`✅ 磁盘管理器初始化完成 (${DISK_SIZE / 1024}KB)`);
    return true;
  }

  /**
   * 创建空的虚拟磁盘文件 (64KB)
   */
  async createDisk() {
    // 创建一个 64KB 的空文件 (全部填充 0)
    const emptyBuffer = Buffer.alloc(DISK_SIZE, 0);
    await fs.writeFile(this.diskPath, emptyBuffer);
    console.log(`📁 已创建虚拟磁盘: ${this.diskPath}`);
  }

  /**
   * 格式化磁盘
   * 写入 Superblock 和初始化 Bitmap
   */
  async formatDisk() {
    console.log('🔧 正在格式化磁盘...');

    // 1. 创建 Superblock (Block 0)
    const superblock = this.createSuperblock();
    await this.writeBlock(SUPERBLOCK_INDEX, superblock);

    // 2. 初始化 Bitmap (Block 1-2)
    // 标记系统块 (Block 0-66) 为已使用
    const bitmap = this.createInitialBitmap();
    await this.writeBlock(BITMAP_START, bitmap.subarray(0, BLOCK_SIZE));
    await this.writeBlock(BITMAP_START + 1, bitmap.subarray(BLOCK_SIZE, BLOCK_SIZE * 2));

    // 3. 初始化 Inode 区 (Block 3-66)
    // 全部标记为空闲 (已经是 0)
    const emptyBlock = Buffer.alloc(BLOCK_SIZE, 0);
    for (let i = INODE_START; i < INODE_START + INODE_COUNT; i++) {
      await this.writeBlock(i, emptyBlock);
    }

    console.log('✅ 磁盘格式化完成');
    console.log(`   - Superblock: Block ${SUPERBLOCK_INDEX}`);
    console.log(`   - Bitmap: Block ${BITMAP_START}-${BITMAP_START + BITMAP_BLOCKS - 1}`);
    console.log(`   - Inode区: Block ${INODE_START}-${INODE_START + INODE_COUNT - 1}`);
    console.log(`   - 数据区: Block ${DATA_START}-${BLOCK_COUNT - 1} (${DATA_BLOCKS} 块)`);

    return true;
  }

  /**
   * 创建 Superblock
   * 包含文件系统元信息
   */
  createSuperblock() {
    const block = Buffer.alloc(BLOCK_SIZE, 0);

    // 魔数 (4 bytes) - 用于验证文件系统
    block.writeUInt32LE(MAGIC_NUMBER, 0);

    // 版本号 (4 bytes)
    block.writeUInt32LE(FS_VERSION, 4);

    // 块大小 (4 bytes)
    block.writeUInt32LE(BLOCK_SIZE, 8);

    // 块总数 (4 bytes)
    block.writeUInt32LE(BLOCK_COUNT, 12);

    // Inode 数量 (4 bytes)
    block.writeUInt32LE(INODE_COUNT, 16);

    // 数据块起始位置 (4 bytes)
    block.writeUInt32LE(DATA_START, 20);

    // 空闲块数量 (4 bytes) - 初始为所有数据块
    block.writeUInt32LE(DATA_BLOCKS, 24);

    // 空闲 Inode 数量 (4 bytes)
    block.writeUInt32LE(INODE_COUNT, 28);

    // 创建时间戳 (4 bytes)
    block.writeUInt32LE(Math.floor(Date.now() / 1000), 32);

    // 最后挂载时间戳 (4 bytes)
    block.writeUInt32LE(Math.floor(Date.now() / 1000), 36);

    return block;
  }

  /**
   * 创建初始 Bitmap
   * 标记系统块为已使用
   */
  createInitialBitmap() {
    // Bitmap 需要 1024 bits = 128 bytes
    const bitmap = Buffer.alloc(BLOCK_SIZE * BITMAP_BLOCKS, 0);

    // 标记系统块 (Block 0 到 Block DATA_START-1) 为已使用
    // DATA_START = 67, 所以需要标记 Block 0-66
    for (let i = 0; i < DATA_START; i++) {
      const byteIndex = Math.floor(i / 8);
      const bitIndex = i % 8;
      bitmap[byteIndex] |= (1 << bitIndex);
    }

    return bitmap;
  }

  /**
   * 验证磁盘格式是否有效
   */
  async validateDisk() {
    try {
      const superblock = await this.readBlock(SUPERBLOCK_INDEX);
      const magic = superblock.readUInt32LE(0);
      return magic === MAGIC_NUMBER;
    } catch (error) {
      console.error('验证磁盘失败:', error.message);
      return false;
    }
  }

  /**
   * 读取指定块 (非阻塞 I/O)
   * @param {number} blockIndex - 块索引 (0-1023)
   * @returns {Promise<Buffer>} - 块数据
   */
  async readBlock(blockIndex) {
    if (blockIndex < 0 || blockIndex >= BLOCK_COUNT) {
      throw new Error(`无效的块索引: ${blockIndex}`);
    }

    const handle = await fs.open(this.diskPath, 'r');
    try {
      const buffer = Buffer.alloc(BLOCK_SIZE);
      const offset = blockIndex * BLOCK_SIZE;
      await handle.read(buffer, 0, BLOCK_SIZE, offset);
      return buffer;
    } finally {
      await handle.close();
    }
  }

  /**
   * 写入指定块 (非阻塞 I/O)
   * @param {number} blockIndex - 块索引 (0-1023)
   * @param {Buffer} data - 要写入的数据 (必须是 64 bytes)
   */
  async writeBlock(blockIndex, data) {
    if (blockIndex < 0 || blockIndex >= BLOCK_COUNT) {
      throw new Error(`无效的块索引: ${blockIndex}`);
    }

    // 确保数据长度正确
    let buffer = data;
    if (data.length < BLOCK_SIZE) {
      buffer = Buffer.alloc(BLOCK_SIZE, 0);
      data.copy(buffer);
    } else if (data.length > BLOCK_SIZE) {
      buffer = data.subarray(0, BLOCK_SIZE);
    }

    const handle = await fs.open(this.diskPath, 'r+');
    try {
      const offset = blockIndex * BLOCK_SIZE;
      await handle.write(buffer, 0, BLOCK_SIZE, offset);
    } finally {
      await handle.close();
    }
  }

  /**
   * 读取多个连续块
   * @param {number} startIndex - 起始块索引
   * @param {number} count - 块数量
   * @returns {Promise<Buffer>} - 合并后的数据
   */
  async readBlocks(startIndex, count) {
    const buffer = Buffer.alloc(BLOCK_SIZE * count);

    const handle = await fs.open(this.diskPath, 'r');
    try {
      const offset = startIndex * BLOCK_SIZE;
      await handle.read(buffer, 0, BLOCK_SIZE * count, offset);
      return buffer;
    } finally {
      await handle.close();
    }
  }

  /**
   * 获取磁盘状态信息
   */
  async getStatus() {
    const superblock = await this.readBlock(SUPERBLOCK_INDEX);

    return {
      magic: superblock.readUInt32LE(0).toString(16).toUpperCase(),
      version: superblock.readUInt32LE(4),
      blockSize: superblock.readUInt32LE(8),
      blockCount: superblock.readUInt32LE(12),
      inodeCount: superblock.readUInt32LE(16),
      dataStart: superblock.readUInt32LE(20),
      freeBlocks: superblock.readUInt32LE(24),
      freeInodes: superblock.readUInt32LE(28),
      createdAt: new Date(superblock.readUInt32LE(32) * 1000),
      mountedAt: new Date(superblock.readUInt32LE(36) * 1000)
    };
  }

  /**
   * 更新 Superblock 中的空闲块计数
   */
  async updateFreeBlockCount(freeBlocks) {
    const superblock = await this.readBlock(SUPERBLOCK_INDEX);
    superblock.writeUInt32LE(freeBlocks, 24);
    await this.writeBlock(SUPERBLOCK_INDEX, superblock);
  }

  /**
   * 更新 Superblock 中的空闲 Inode 计数
   */
  async updateFreeInodeCount(freeInodes) {
    const superblock = await this.readBlock(SUPERBLOCK_INDEX);
    superblock.writeUInt32LE(freeInodes, 28);
    await this.writeBlock(SUPERBLOCK_INDEX, superblock);
  }

  /**
   * 获取 Bitmap 数据 (用于可视化)
   * @returns {Promise<Uint8Array>} - 1024 位的 bitmap
   */
  async getBitmap() {
    const bitmapData = await this.readBlocks(BITMAP_START, BITMAP_BLOCKS);
    // 转换为 Uint8Array 便于前端处理
    return new Uint8Array(bitmapData);
  }

  /**
   * 获取所有块的使用状态 (用于可视化)
   * @returns {Promise<Array>} - 块状态数组
   */
  async getBlockStatus() {
    const bitmap = await this.getBitmap();
    const status = [];

    for (let i = 0; i < BLOCK_COUNT; i++) {
      const byteIndex = Math.floor(i / 8);
      const bitIndex = i % 8;
      const isUsed = (bitmap[byteIndex] & (1 << bitIndex)) !== 0;

      let type = 'free';
      if (i === SUPERBLOCK_INDEX) {
        type = 'superblock';
      } else if (i >= BITMAP_START && i < BITMAP_START + BITMAP_BLOCKS) {
        type = 'bitmap';
      } else if (i >= INODE_START && i < DATA_START) {
        type = 'inode';
      } else if (isUsed) {
        type = 'data';
      }

      status.push({
        index: i,
        used: isUsed,
        type: type
      });
    }

    return status;
  }

  /**
   * 关闭磁盘管理器
   */
  async close() {
    if (this.fileHandle) {
      await this.fileHandle.close();
      this.fileHandle = null;
    }
    this.initialized = false;
    console.log('📀 磁盘管理器已关闭');
  }
}

export default DiskManager;

