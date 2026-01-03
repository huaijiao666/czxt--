# 🚀 操作系统模拟器 - 项目开发计划

## 📋 项目概述

| 项目信息 | 详情 |
|---------|------|
| 项目名称 | OS Simulator (操作系统模拟器) |
| 项目类型 | 大学课程设计 |
| 技术栈 | React + Vite + TailwindCSS (前端) / Node.js + Express + Socket.io (后端) |
| 数据存储 | virtual_disk.bin (64KB 虚拟磁盘) |

---

## 🔧 核心算法约束

| 模块 | 算法/技术 | 说明 |
|------|----------|------|
| 磁盘组织 | 块大小 64B, 共 1024 块 | 总容量 64KB |
| 空闲空间管理 | **位示图 (Bitmap)** | 使用 bit 标记块状态 |
| 文件存储 | **混合索引分配** + Inode | 支持大文件的索引结构 |
| 文件 I/O | **非阻塞 I/O** | 使用 Node.js 异步 API |
| 进程通信 (IPC) | **共享内存** | SharedArrayBuffer |
| 同步机制 | **条件变量** | Atomics.wait() / Atomics.notify() |
| CPU 调度 | **时间片轮转 (RR)** | Worker Threads 模拟 |

---

## 📁 项目结构预览

```
czxt课设/
├── PLAN.md                    # 本文件 - 开发计划
├── README.md                  # 项目说明文档
├── REPORT.md                  # 课程设计报告 (Phase 5)
│
├── client/                    # 前端 React 应用
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Terminal.jsx       # 终端命令行界面
│   │   │   ├── DiskVisualization.jsx   # 磁盘可视化 (32x32 网格)
│   │   │   └── MemoryVisualization.jsx # 内存缓冲区可视化
│   │   ├── hooks/
│   │   │   └── useSocket.js       # Socket.io 连接 Hook
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── server/                    # 后端 Node.js 内核
│   ├── core/
│   │   ├── DiskManager.js         # 磁盘管理器 (Block I/O)
│   │   ├── FileSystem.js          # 文件系统 (Inode + Index)
│   │   ├── BufferManager.js       # 缓冲区管理 (LRU)
│   │   └── Scheduler.js           # 进程调度器 (Round Robin)
│   ├── workers/
│   │   └── ProcessWorker.js       # Worker Thread 进程模拟
│   ├── data/
│   │   └── virtual_disk.bin       # 虚拟磁盘文件
│   ├── index.js                   # Express + Socket.io 入口
│   └── package.json
│
└── docs/                      # 设计文档
    └── diagrams/              # Mermaid 图表
```

---

## 🗓️ 开发阶段计划

### ✅ Phase 1: 项目脚手架 & 内核基础
**状态**: ✅ 已完成

**任务清单**:
- [x] 初始化 `client/` (React + Vite + TailwindCSS)
- [x] 初始化 `server/` (Node.js + Express + Socket.io)
- [x] 实现 `DiskManager` 类
  - [x] 初始化 `virtual_disk.bin` (64KB)
  - [x] 实现 `formatDisk()` - 写入 Superblock 和空 Bitmap
  - [x] 实现 `readBlock(index)` - 非阻塞读取块
  - [x] 实现 `writeBlock(index, data)` - 非阻塞写入块
- [x] 设计磁盘布局:
  ```
  Block 0:      Superblock (魔数、版本、块大小等)
  Block 1-2:    Bitmap (1024 bits = 128 bytes, 需要 2 个块)
  Block 3-66:   Inode 区 (64 个 Inode, 每个 64 bytes)
  Block 67-1023: 数据区 (957 个数据块)
  ```

---

### ✅ Phase 2: 文件系统逻辑 ("驱动层")
**状态**: ✅ 已完成

**任务清单**:
- [x] 实现 `FileSystem` 类
- [x] Bitmap 操作:
  - [x] `findFreeBlock()` - 查找空闲块
  - [x] `allocateBlock()` - 分配块
  - [x] `freeBlock(index)` - 释放块
- [x] Inode 结构定义:
  ```javascript
  {
    name: string,       // 文件名 (最长 28 字节)
    size: number,       // 文件大小
    type: 'file'|'dir', // 类型
    createdAt: number,  // 创建时间戳
    modifiedAt: number, // 修改时间戳
    directBlocks: [10], // 10 个直接块索引
    indirectBlock: number, // 一级间接块索引
  }
  ```
- [x] 文件操作实现:
  - [x] `touch(filename)` - 创建空文件
  - [x] `rm(filename)` - 删除文件
  - [x] `ls()` - 列出所有文件
  - [x] `write(filename, content)` - 写入内容
  - [x] `read(filename)` - 读取内容
  - [x] `cat(filename)` - 显示文件内容

---

### ✅ Phase 3: 内存 & 并发 (核心难点)
**状态**: ✅ 已完成

**任务清单**:
- [x] 共享内存 IPC:
  - [x] 创建 `SharedArrayBuffer` (8 个内存页, 每页 64 bytes)
  - [x] 将共享缓冲区传递给 Worker Threads
- [x] `BufferManager` 实现 (Worker 内):
  - [x] 使用 `Atomics` 实现锁机制
  - [x] 实现条件变量 (`Atomics.wait()` / `Atomics.notify()`)
  - [x] 实现 **LRU 替换算法**
  - [x] 脏页管理 (Dirty Page → 写回磁盘)
- [x] `Scheduler` 实现:
  - [x] 进程控制块 (PCB) 结构
  - [x] 时间片轮转调度
  - [x] Worker 通过 `postMessage` 模拟让出 CPU

---

### ✅ Phase 4: 前端可视化
**状态**: ✅ 已完成

**任务清单**:
- [x] 终端 UI (`Terminal.jsx`):
  - [x] 深色主题命令行界面
  - [x] 支持所有文件/内存/进程管理命令
  - [x] 命令历史 (上下键)
  - [x] 命令自动补全 (Tab键)
  - [x] 语法高亮
- [x] 磁盘可视化 (`DiskVisualization.jsx`):
  - [x] 32x32 网格 (1024 块)
  - [x] 颜色编码 (Superblock/Bitmap/Inode/Data/Free)
  - [x] 悬停详情、点击选中
  - [x] Socket.io 实时更新
- [x] 内存可视化 (`MemoryVisualization.jsx`):
  - [x] 显示 8 个缓冲页
  - [x] 状态标识: Dirty/Clean/Empty
  - [x] 块映射、进程归属显示
- [x] 进程可视化 (`ProcessVisualization.jsx`):
  - [x] 调度器状态显示
  - [x] 当前运行进程、时间片进度
  - [x] 就绪队列可视化
  - [x] 进程列表

---

### ✅ Phase 5: 文档撰写
**状态**: ✅ 已完成

**任务清单**:
- [x] 生成 `REPORT.md` (中文)
- [x] 章节内容:
  - [x] 需求分析
  - [x] 系统设计 (Mermaid 流程图)
    - [x] 总体架构图
    - [x] 磁盘布局设计图
    - [x] 混合索引分配图
    - [x] 共享内存 IPC 设计图
    - [x] 条件变量同步时序图
    - [x] 时间片轮转状态图
  - [x] 实现细节 (重点: SharedArrayBuffer + Atomics)
  - [x] 用户手册
  - [x] 测试用例与结果
  - [x] 总结与展望

---

## 📊 进度追踪

| 阶段 | 状态 | 开始时间 | 完成时间 | 备注 |
|------|------|----------|----------|------|
| Phase 1 | ✅ 已完成 | 2026-01-03 | 2026-01-03 | 内核基础 |
| Phase 2 | ✅ 已完成 | 2026-01-03 | 2026-01-03 | 文件系统 |
| Phase 3 | ✅ 已完成 | 2026-01-03 | 2026-01-03 | 并发控制 |
| Phase 4 | ✅ 已完成 | 2026-01-03 | 2026-01-03 | 前端界面 |
| Phase 5 | ✅ 已完成 | 2026-01-03 | 2026-01-03 | 文档报告 |

---

## 🔗 关键技术参考

- [Node.js SharedArrayBuffer](https://nodejs.org/api/worker_threads.html#worker_threads_new_worker_filename_options)
- [Atomics API](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics)
- [Socket.io 实时通信](https://socket.io/docs/v4/)
- [Vite + React 快速开始](https://vitejs.dev/guide/)

---

> 📌 **下一步**: 确认后开始 Phase 1 实现

