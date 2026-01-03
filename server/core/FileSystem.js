/**
 * FileSystem - 文件系统
 * ================================
 * 基于 Inode + 混合索引分配的文件系统实现
 * 
 * 磁盘布局:
 * - Block 0:      Superblock
 * - Block 1-2:    Bitmap (位示图)
 * - Block 3-66:   Inode Table (64个 Inode)
 * - Block 67-1023: Data Blocks (数据区)
 */

import {
  BLOCK_SIZE,
  BLOCK_COUNT,
  BITMAP_START,
  BITMAP_BLOCKS,
  INODE_START,
  INODE_COUNT,
  INODE_SIZE,
  DATA_START,
  DATA_BLOCKS,
  INODE_FREE,
  INODE_FILE,
  INODE_DIR,
  INODE_NAME_OFFSET,
  INODE_NAME_LENGTH,
  INODE_SIZE_OFFSET,
  INODE_TYPE_OFFSET,
  INODE_FLAGS_OFFSET,
  INODE_CREATED_OFFSET,
  INODE_MODIFIED_OFFSET,
  INODE_DIRECT_OFFSET,
  INODE_DIRECT_COUNT,
  INODE_INDIRECT_OFFSET,
  ERR_OK,
  ERR_FILE_NOT_FOUND,
  ERR_FILE_EXISTS,
  ERR_DISK_FULL,
  ERR_NO_FREE_INODE,
  ERR_INVALID_NAME,
  ERR_FILE_TOO_LARGE
} from './constants.js';

export class FileSystem {
  constructor(diskManager) {
    this.disk = diskManager;
    this.bitmapCache = null;  // 缓存位示图
  }

  // ============ Bitmap 操作 ============

  /**
   * 加载位示图到缓存
   */
  async loadBitmap() {
    const block1 = await this.disk.readBlock(BITMAP_START);
    const block2 = await this.disk.readBlock(BITMAP_START + 1);
    this.bitmapCache = Buffer.concat([block1, block2]);
    return this.bitmapCache;
  }

  /**
   * 保存位示图到磁盘
   */
  async saveBitmap() {
    if (!this.bitmapCache) return;
    await this.disk.writeBlock(BITMAP_START, this.bitmapCache.subarray(0, BLOCK_SIZE));
    await this.disk.writeBlock(BITMAP_START + 1, this.bitmapCache.subarray(BLOCK_SIZE, BLOCK_SIZE * 2));
  }

  /**
   * 检查块是否被使用
   * @param {number} blockIndex - 块索引
   */
  isBlockUsed(blockIndex) {
    if (!this.bitmapCache) return true;
    const byteIndex = Math.floor(blockIndex / 8);
    const bitIndex = blockIndex % 8;
    return (this.bitmapCache[byteIndex] & (1 << bitIndex)) !== 0;
  }

  /**
   * 标记块为已使用
   * @param {number} blockIndex - 块索引
   */
  markBlockUsed(blockIndex) {
    if (!this.bitmapCache) return;
    const byteIndex = Math.floor(blockIndex / 8);
    const bitIndex = blockIndex % 8;
    this.bitmapCache[byteIndex] |= (1 << bitIndex);
  }

  /**
   * 标记块为空闲
   * @param {number} blockIndex - 块索引
   */
  markBlockFree(blockIndex) {
    if (!this.bitmapCache) return;
    const byteIndex = Math.floor(blockIndex / 8);
    const bitIndex = blockIndex % 8;
    this.bitmapCache[byteIndex] &= ~(1 << bitIndex);
  }

  /**
   * 查找空闲数据块
   * @returns {number} 空闲块索引，-1 表示无空闲块
   */
  findFreeBlock() {
    if (!this.bitmapCache) return -1;

    // 只在数据区查找 (Block DATA_START 到 BLOCK_COUNT-1)
    for (let i = DATA_START; i < BLOCK_COUNT; i++) {
      if (!this.isBlockUsed(i)) {
        return i;
      }
    }
    return -1;
  }

  /**
   * 分配一个数据块
   * @returns {number} 分配的块索引，-1 表示失败
   */
  async allocateBlock() {
    await this.loadBitmap();
    
    const blockIndex = this.findFreeBlock();
    if (blockIndex === -1) {
      return -1;  // 磁盘已满
    }

    this.markBlockUsed(blockIndex);
    await this.saveBitmap();
    await this.updateFreeBlockCount(-1);

    return blockIndex;
  }

  /**
   * 释放一个数据块
   * @param {number} blockIndex - 要释放的块索引
   */
  async freeBlock(blockIndex) {
    if (blockIndex < DATA_START || blockIndex >= BLOCK_COUNT) {
      return false;  // 不能释放系统块
    }

    await this.loadBitmap();
    
    if (!this.isBlockUsed(blockIndex)) {
      return false;  // 块已经是空闲的
    }

    this.markBlockFree(blockIndex);
    
    // 清空块内容
    const emptyBlock = Buffer.alloc(BLOCK_SIZE, 0);
    await this.disk.writeBlock(blockIndex, emptyBlock);
    
    await this.saveBitmap();
    await this.updateFreeBlockCount(1);

    return true;
  }

  /**
   * 更新空闲块计数
   */
  async updateFreeBlockCount(delta) {
    const superblock = await this.disk.readBlock(0);
    const currentFree = superblock.readUInt32LE(24);
    superblock.writeUInt32LE(currentFree + delta, 24);
    await this.disk.writeBlock(0, superblock);
  }

  /**
   * 获取空闲块数量
   */
  async getFreeBlockCount() {
    await this.loadBitmap();
    let count = 0;
    for (let i = DATA_START; i < BLOCK_COUNT; i++) {
      if (!this.isBlockUsed(i)) {
        count++;
      }
    }
    return count;
  }

  // ============ Inode 操作 ============

  /**
   * 读取 Inode
   * @param {number} inodeIndex - Inode 索引 (0-63)
   */
  async readInode(inodeIndex) {
    if (inodeIndex < 0 || inodeIndex >= INODE_COUNT) {
      return null;
    }

    const blockIndex = INODE_START + inodeIndex;
    const block = await this.disk.readBlock(blockIndex);

    return this.parseInode(block, inodeIndex);
  }

  /**
   * 解析 Inode 数据
   */
  parseInode(buffer, inodeIndex) {
    const type = buffer.readUInt8(INODE_TYPE_OFFSET);
    
    if (type === INODE_FREE) {
      return null;
    }

    // 读取文件名 (去除尾部的 null 字符)
    let name = buffer.toString('utf8', INODE_NAME_OFFSET, INODE_NAME_OFFSET + INODE_NAME_LENGTH);
    name = name.replace(/\0+$/, '');

    // 读取直接块索引
    const directBlocks = [];
    for (let i = 0; i < INODE_DIRECT_COUNT; i++) {
      const blockIdx = buffer.readUInt16LE(INODE_DIRECT_OFFSET + i * 2);
      directBlocks.push(blockIdx);
    }

    return {
      index: inodeIndex,
      name: name,
      size: buffer.readUInt32LE(INODE_SIZE_OFFSET),
      type: type,
      flags: buffer.readUInt8(INODE_FLAGS_OFFSET),
      createdAt: buffer.readUInt32LE(INODE_CREATED_OFFSET),
      modifiedAt: buffer.readUInt32LE(INODE_MODIFIED_OFFSET),
      directBlocks: directBlocks,
      indirectBlock: buffer.readUInt16LE(INODE_INDIRECT_OFFSET)
    };
  }

  /**
   * 写入 Inode
   * @param {number} inodeIndex - Inode 索引
   * @param {object} inode - Inode 数据
   */
  async writeInode(inodeIndex, inode) {
    if (inodeIndex < 0 || inodeIndex >= INODE_COUNT) {
      return false;
    }

    const buffer = Buffer.alloc(BLOCK_SIZE, 0);

    // 写入文件名
    const nameBuffer = Buffer.from(inode.name || '', 'utf8');
    nameBuffer.copy(buffer, INODE_NAME_OFFSET, 0, Math.min(nameBuffer.length, INODE_NAME_LENGTH));

    // 写入其他字段
    buffer.writeUInt32LE(inode.size || 0, INODE_SIZE_OFFSET);
    buffer.writeUInt8(inode.type || INODE_FREE, INODE_TYPE_OFFSET);
    buffer.writeUInt8(inode.flags || 0, INODE_FLAGS_OFFSET);
    buffer.writeUInt32LE(inode.createdAt || Math.floor(Date.now() / 1000), INODE_CREATED_OFFSET);
    buffer.writeUInt32LE(inode.modifiedAt || Math.floor(Date.now() / 1000), INODE_MODIFIED_OFFSET);

    // 写入直接块索引
    const directBlocks = inode.directBlocks || [];
    for (let i = 0; i < INODE_DIRECT_COUNT; i++) {
      buffer.writeUInt16LE(directBlocks[i] || 0, INODE_DIRECT_OFFSET + i * 2);
    }

    // 写入间接块索引
    buffer.writeUInt16LE(inode.indirectBlock || 0, INODE_INDIRECT_OFFSET);

    const blockIndex = INODE_START + inodeIndex;
    await this.disk.writeBlock(blockIndex, buffer);

    return true;
  }

  /**
   * 查找空闲 Inode
   * @returns {number} 空闲 Inode 索引，-1 表示无空闲
   */
  async findFreeInode() {
    for (let i = 0; i < INODE_COUNT; i++) {
      const inode = await this.readInode(i);
      if (inode === null) {
        return i;
      }
    }
    return -1;
  }

  /**
   * 通过文件名查找 Inode
   * @param {string} filename - 文件名
   */
  async findInodeByName(filename) {
    for (let i = 0; i < INODE_COUNT; i++) {
      const inode = await this.readInode(i);
      if (inode && inode.name === filename) {
        return inode;
      }
    }
    return null;
  }

  /**
   * 删除 Inode (标记为空闲)
   */
  async deleteInode(inodeIndex) {
    const emptyInode = {
      name: '',
      size: 0,
      type: INODE_FREE,
      flags: 0,
      createdAt: 0,
      modifiedAt: 0,
      directBlocks: [],
      indirectBlock: 0
    };
    await this.writeInode(inodeIndex, emptyInode);
    await this.updateFreeInodeCount(1);
  }

  /**
   * 更新空闲 Inode 计数
   */
  async updateFreeInodeCount(delta) {
    const superblock = await this.disk.readBlock(0);
    const currentFree = superblock.readUInt32LE(28);
    superblock.writeUInt32LE(currentFree + delta, 28);
    await this.disk.writeBlock(0, superblock);
  }

  // ============ 文件操作 ============

  /**
   * 创建空文件 (touch)
   * @param {string} filename - 文件名
   */
  async touch(filename) {
    // 验证文件名
    if (!filename || filename.length > INODE_NAME_LENGTH) {
      return { success: false, error: ERR_INVALID_NAME, message: '无效的文件名' };
    }

    // 检查文件是否已存在
    const existing = await this.findInodeByName(filename);
    if (existing) {
      // 文件已存在，更新修改时间
      existing.modifiedAt = Math.floor(Date.now() / 1000);
      await this.writeInode(existing.index, existing);
      return { success: true, message: `更新 '${filename}' 的时间戳` };
    }

    // 查找空闲 Inode
    const inodeIndex = await this.findFreeInode();
    if (inodeIndex === -1) {
      return { success: false, error: ERR_NO_FREE_INODE, message: '没有空闲的 Inode' };
    }

    // 创建新 Inode
    const now = Math.floor(Date.now() / 1000);
    const newInode = {
      name: filename,
      size: 0,
      type: INODE_FILE,
      flags: 0,
      createdAt: now,
      modifiedAt: now,
      directBlocks: new Array(INODE_DIRECT_COUNT).fill(0),
      indirectBlock: 0
    };

    await this.writeInode(inodeIndex, newInode);
    await this.updateFreeInodeCount(-1);

    return { success: true, message: `已创建文件 '${filename}'` };
  }

  /**
   * 删除文件 (rm)
   * @param {string} filename - 文件名
   */
  async rm(filename) {
    // 查找文件
    const inode = await this.findInodeByName(filename);
    if (!inode) {
      return { success: false, error: ERR_FILE_NOT_FOUND, message: `文件 '${filename}' 不存在` };
    }

    // 释放所有直接块
    for (const blockIdx of inode.directBlocks) {
      if (blockIdx > 0) {
        await this.freeBlock(blockIdx);
      }
    }

    // 释放间接块及其指向的数据块
    if (inode.indirectBlock > 0) {
      const indirectData = await this.disk.readBlock(inode.indirectBlock);
      // 间接块可存储 32 个块索引 (每个 2 bytes)
      for (let i = 0; i < 32; i++) {
        const blockIdx = indirectData.readUInt16LE(i * 2);
        if (blockIdx > 0) {
          await this.freeBlock(blockIdx);
        }
      }
      await this.freeBlock(inode.indirectBlock);
    }

    // 删除 Inode
    await this.deleteInode(inode.index);

    return { success: true, message: `已删除文件 '${filename}'` };
  }

  /**
   * 列出所有文件 (ls)
   */
  async ls() {
    const files = [];

    for (let i = 0; i < INODE_COUNT; i++) {
      const inode = await this.readInode(i);
      if (inode && inode.type === INODE_FILE) {
        files.push({
          name: inode.name,
          size: inode.size,
          createdAt: new Date(inode.createdAt * 1000),
          modifiedAt: new Date(inode.modifiedAt * 1000),
          blocks: this.countUsedBlocks(inode)
        });
      }
    }

    return { success: true, files: files };
  }

  /**
   * 计算文件使用的块数
   */
  countUsedBlocks(inode) {
    let count = 0;
    for (const blockIdx of inode.directBlocks) {
      if (blockIdx > 0) count++;
    }
    if (inode.indirectBlock > 0) {
      count++;  // 间接块本身
      // TODO: 需要读取间接块来计算实际数据块数
    }
    return count;
  }

  /**
   * 写入文件内容 (write)
   * @param {string} filename - 文件名
   * @param {string} content - 文件内容
   */
  async write(filename, content) {
    // 查找或创建文件
    let inode = await this.findInodeByName(filename);
    
    if (!inode) {
      // 文件不存在，先创建
      const result = await this.touch(filename);
      if (!result.success) {
        return result;
      }
      inode = await this.findInodeByName(filename);
    }

    // 将内容转换为 Buffer
    const contentBuffer = Buffer.from(content, 'utf8');
    const contentSize = contentBuffer.length;

    // 计算需要的块数
    const blocksNeeded = Math.ceil(contentSize / BLOCK_SIZE);
    
    // 检查是否超过最大容量 (10 直接块 + 32 间接块 = 42 块 = 2688 bytes)
    const maxBlocks = INODE_DIRECT_COUNT + 32;
    if (blocksNeeded > maxBlocks) {
      return { 
        success: false, 
        error: ERR_FILE_TOO_LARGE, 
        message: `文件过大，最大支持 ${maxBlocks * BLOCK_SIZE} bytes` 
      };
    }

    // 释放旧的数据块
    for (const blockIdx of inode.directBlocks) {
      if (blockIdx > 0) {
        await this.freeBlock(blockIdx);
      }
    }
    if (inode.indirectBlock > 0) {
      const indirectData = await this.disk.readBlock(inode.indirectBlock);
      for (let i = 0; i < 32; i++) {
        const blockIdx = indirectData.readUInt16LE(i * 2);
        if (blockIdx > 0) {
          await this.freeBlock(blockIdx);
        }
      }
      await this.freeBlock(inode.indirectBlock);
    }

    // 重新初始化块索引
    inode.directBlocks = new Array(INODE_DIRECT_COUNT).fill(0);
    inode.indirectBlock = 0;

    // 分配新的数据块并写入内容
    let bytesWritten = 0;
    let blockCount = 0;
    const indirectBlocks = [];

    while (bytesWritten < contentSize) {
      // 分配新块
      const newBlockIndex = await this.allocateBlock();
      if (newBlockIndex === -1) {
        return { success: false, error: ERR_DISK_FULL, message: '磁盘空间不足' };
      }

      // 写入数据
      const chunkStart = bytesWritten;
      const chunkEnd = Math.min(bytesWritten + BLOCK_SIZE, contentSize);
      const chunk = Buffer.alloc(BLOCK_SIZE, 0);
      contentBuffer.copy(chunk, 0, chunkStart, chunkEnd);
      await this.disk.writeBlock(newBlockIndex, chunk);

      // 记录块索引
      if (blockCount < INODE_DIRECT_COUNT) {
        inode.directBlocks[blockCount] = newBlockIndex;
      } else {
        indirectBlocks.push(newBlockIndex);
      }

      bytesWritten = chunkEnd;
      blockCount++;
    }

    // 如果有间接块，写入间接块索引
    if (indirectBlocks.length > 0) {
      const indirectBlockIndex = await this.allocateBlock();
      if (indirectBlockIndex === -1) {
        return { success: false, error: ERR_DISK_FULL, message: '磁盘空间不足' };
      }

      const indirectData = Buffer.alloc(BLOCK_SIZE, 0);
      for (let i = 0; i < indirectBlocks.length; i++) {
        indirectData.writeUInt16LE(indirectBlocks[i], i * 2);
      }
      await this.disk.writeBlock(indirectBlockIndex, indirectData);
      inode.indirectBlock = indirectBlockIndex;
    }

    // 更新 Inode
    inode.size = contentSize;
    inode.modifiedAt = Math.floor(Date.now() / 1000);
    await this.writeInode(inode.index, inode);

    return { 
      success: true, 
      message: `已写入 ${contentSize} 字节到 '${filename}'`,
      bytesWritten: contentSize,
      blocksUsed: blockCount + (indirectBlocks.length > 0 ? 1 : 0)
    };
  }

  /**
   * 读取文件内容 (read/cat)
   * @param {string} filename - 文件名
   */
  async read(filename) {
    // 查找文件
    const inode = await this.findInodeByName(filename);
    if (!inode) {
      return { success: false, error: ERR_FILE_NOT_FOUND, message: `文件 '${filename}' 不存在` };
    }

    // 收集所有数据块索引
    const blockIndices = [];

    // 直接块
    for (const blockIdx of inode.directBlocks) {
      if (blockIdx > 0) {
        blockIndices.push(blockIdx);
      }
    }

    // 间接块
    if (inode.indirectBlock > 0) {
      const indirectData = await this.disk.readBlock(inode.indirectBlock);
      for (let i = 0; i < 32; i++) {
        const blockIdx = indirectData.readUInt16LE(i * 2);
        if (blockIdx > 0) {
          blockIndices.push(blockIdx);
        }
      }
    }

    // 读取所有数据块
    let content = Buffer.alloc(0);
    for (const blockIdx of blockIndices) {
      const block = await this.disk.readBlock(blockIdx);
      content = Buffer.concat([content, block]);
    }

    // 截取实际大小
    content = content.subarray(0, inode.size);

    return {
      success: true,
      content: content.toString('utf8'),
      size: inode.size
    };
  }

  /**
   * 获取文件详细信息 (stat)
   * @param {string} filename - 文件名
   */
  async stat(filename) {
    const inode = await this.findInodeByName(filename);
    if (!inode) {
      return { success: false, error: ERR_FILE_NOT_FOUND, message: `文件 '${filename}' 不存在` };
    }

    // 收集块信息
    const blocks = [];
    for (const blockIdx of inode.directBlocks) {
      if (blockIdx > 0) {
        blocks.push({ type: 'direct', index: blockIdx });
      }
    }
    if (inode.indirectBlock > 0) {
      blocks.push({ type: 'indirect', index: inode.indirectBlock });
      const indirectData = await this.disk.readBlock(inode.indirectBlock);
      for (let i = 0; i < 32; i++) {
        const blockIdx = indirectData.readUInt16LE(i * 2);
        if (blockIdx > 0) {
          blocks.push({ type: 'indirect-data', index: blockIdx });
        }
      }
    }

    return {
      success: true,
      info: {
        name: inode.name,
        size: inode.size,
        type: inode.type === INODE_FILE ? 'file' : 'directory',
        inode: inode.index,
        blocks: blocks,
        blockCount: blocks.length,
        createdAt: new Date(inode.createdAt * 1000),
        modifiedAt: new Date(inode.modifiedAt * 1000)
      }
    };
  }
}

export default FileSystem;

