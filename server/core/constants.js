/**
 * 操作系统模拟器 - 常量定义
 * ================================
 * 定义磁盘布局、块大小等系统常量
 */

// ============ 磁盘基本参数 ============
export const BLOCK_SIZE = 64;           // 块大小: 64 字节
export const BLOCK_COUNT = 1024;        // 块总数: 1024 个
export const DISK_SIZE = BLOCK_SIZE * BLOCK_COUNT;  // 磁盘总大小: 64KB

// ============ 磁盘布局 ============
// Block 0:      Superblock
// Block 1-2:    Bitmap (位示图, 1024 bits = 128 bytes = 2 blocks)
// Block 3-66:   Inode Table (64 个 Inode, 每个 64 bytes)
// Block 67-1023: Data Blocks (数据区)

export const SUPERBLOCK_INDEX = 0;      // Superblock 位置
export const BITMAP_START = 1;          // Bitmap 起始块
export const BITMAP_BLOCKS = 2;         // Bitmap 占用块数
export const INODE_START = 3;           // Inode 区起始块
export const INODE_COUNT = 64;          // Inode 数量
export const INODE_SIZE = 64;           // 每个 Inode 大小 (bytes)
export const INODE_BLOCKS = INODE_COUNT; // Inode 区占用块数 (64块)
export const DATA_START = INODE_START + INODE_BLOCKS;  // 数据区起始块 (Block 67)
export const DATA_BLOCKS = BLOCK_COUNT - DATA_START;   // 数据块数量 (957块)

// ============ Superblock 魔数 ============
export const MAGIC_NUMBER = 0x4F53494D;  // "OSIM" in hex (OS Simulator)
export const FS_VERSION = 1;             // 文件系统版本

// ============ Inode 类型 ============
export const INODE_FREE = 0;            // 空闲
export const INODE_FILE = 1;            // 普通文件
export const INODE_DIR = 2;             // 目录

// ============ Inode 结构偏移 ============
// name:         0-27  (28 bytes) 文件名
// size:         28-31 (4 bytes)  文件大小
// type:         32    (1 byte)   类型
// flags:        33    (1 byte)   标志位
// createdAt:    34-37 (4 bytes)  创建时间
// modifiedAt:   38-41 (4 bytes)  修改时间
// directBlocks: 42-61 (20 bytes) 10个直接块索引 (每个2字节)
// indirectBlock:62-63 (2 bytes)  间接块索引
export const INODE_NAME_OFFSET = 0;
export const INODE_NAME_LENGTH = 28;
export const INODE_SIZE_OFFSET = 28;
export const INODE_TYPE_OFFSET = 32;
export const INODE_FLAGS_OFFSET = 33;
export const INODE_CREATED_OFFSET = 34;
export const INODE_MODIFIED_OFFSET = 38;
export const INODE_DIRECT_OFFSET = 42;
export const INODE_DIRECT_COUNT = 10;     // 10个直接块
export const INODE_INDIRECT_OFFSET = 62;

// ============ 内存缓冲区参数 ============
export const BUFFER_PAGE_COUNT = 8;      // 缓冲页数量
export const BUFFER_PAGE_SIZE = BLOCK_SIZE;  // 每页大小 = 块大小

// ============ 调度器参数 ============
export const TIME_SLICE = 100;           // 时间片: 100ms

// ============ 错误码 ============
export const ERR_OK = 0;
export const ERR_FILE_NOT_FOUND = -1;
export const ERR_FILE_EXISTS = -2;
export const ERR_DISK_FULL = -3;
export const ERR_NO_FREE_INODE = -4;
export const ERR_INVALID_NAME = -5;
export const ERR_FILE_TOO_LARGE = -6;
export const ERR_IO_ERROR = -7;

