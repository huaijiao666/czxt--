# 操作系统模拟器 - 课程设计报告

<div align="center">

## 🖥️ OS Simulator

**基于 Web 的操作系统核心功能模拟系统**

---

| 项目信息 | 详情 |
|:--------:|:----:|
| 课程名称 | 操作系统 |
| 项目类型 | 课程设计 |
| 开发周期 | 2026年1月 |

</div>

---

## 目录

1. [需求分析](#1-需求分析)
2. [系统设计](#2-系统设计)
3. [实现细节](#3-实现细节)
4. [用户手册](#4-用户手册)
5. [测试用例](#5-测试用例)
6. [总结与展望](#6-总结与展望)

---

## 1. 需求分析

### 1.1 项目背景

操作系统是计算机系统的核心软件，负责管理计算机硬件资源和提供用户接口。为了深入理解操作系统的工作原理，本项目设计并实现了一个基于 Web 的操作系统模拟器，模拟了文件系统、内存管理、进程调度等核心功能。

### 1.2 功能需求

#### 1.2.1 文件系统
| 需求编号 | 功能描述 | 优先级 |
|:--------:|:---------|:------:|
| FS-01 | 支持虚拟磁盘的创建和格式化 | 高 |
| FS-02 | 使用位示图管理磁盘空闲空间 | 高 |
| FS-03 | 基于 Inode 的文件索引结构 | 高 |
| FS-04 | 支持混合索引分配方式 | 高 |
| FS-05 | 文件基本操作：创建、删除、读写 | 高 |
| FS-06 | 非阻塞 I/O 操作 | 中 |

#### 1.2.2 内存管理
| 需求编号 | 功能描述 | 优先级 |
|:--------:|:---------|:------:|
| MM-01 | 基于共享内存的进程通信 (IPC) | 高 |
| MM-02 | 缓冲区管理（Buffer Pool） | 高 |
| MM-03 | LRU 页面替换算法 | 高 |
| MM-04 | 脏页管理与写回机制 | 中 |

#### 1.2.3 进程管理
| 需求编号 | 功能描述 | 优先级 |
|:--------:|:---------|:------:|
| PM-01 | 进程创建与终止 | 高 |
| PM-02 | 时间片轮转调度算法 | 高 |
| PM-03 | 进程状态管理 | 高 |
| PM-04 | 基于条件变量的同步机制 | 中 |

#### 1.2.4 用户界面
| 需求编号 | 功能描述 | 优先级 |
|:--------:|:---------|:------:|
| UI-01 | 终端命令行界面 | 高 |
| UI-02 | 磁盘可视化 (32×32 网格) | 高 |
| UI-03 | 内存缓冲区可视化 | 中 |
| UI-04 | 进程调度可视化 | 中 |
| UI-05 | 实时状态更新 | 中 |

### 1.3 非功能需求

| 类型 | 描述 |
|:----:|:-----|
| 性能 | 命令响应时间 < 100ms |
| 可用性 | 支持现代浏览器 (Chrome, Firefox, Edge) |
| 可维护性 | 模块化设计，代码注释完善 |
| 教学性 | 算法实现清晰，便于理解学习 |

### 1.4 技术选型

| 层次 | 技术 | 说明 |
|:----:|:-----|:-----|
| 前端框架 | React 18 + Vite | 现代化组件开发 |
| 样式方案 | TailwindCSS | 原子化 CSS |
| 实时通信 | Socket.io | 双向实时通信 |
| 后端运行时 | Node.js 18+ | JavaScript 服务端 |
| Web 框架 | Express | 轻量级 HTTP 框架 |
| 并发模型 | Worker Threads | 多线程模拟进程 |
| 共享内存 | SharedArrayBuffer | 进程间共享数据 |
| 同步原语 | Atomics API | 原子操作与等待/通知 |

---

## 2. 系统设计

### 2.1 总体架构

```mermaid
graph TB
    subgraph Frontend["前端 (React)"]
        Terminal["💻 Terminal<br/>命令行界面"]
        DiskViz["💾 DiskViz<br/>磁盘可视化"]
        MemViz["🧠 MemViz<br/>内存可视化"]
        ProcViz["⚙️ ProcViz<br/>进程可视化"]
    end

    subgraph Communication["通信层"]
        SocketIO["Socket.io<br/>实时双向通信"]
    end

    subgraph Backend["后端 (Node.js 内核)"]
        API["Express API<br/>REST 接口"]
        
        subgraph Core["核心模块"]
            DiskMgr["DiskManager<br/>磁盘管理"]
            FileSys["FileSystem<br/>文件系统"]
            BufMgr["BufferManager<br/>缓冲区管理"]
            Sched["Scheduler<br/>进程调度"]
        end
        
        subgraph Memory["共享内存"]
            SAB["SharedArrayBuffer<br/>共享数据区"]
        end
        
        subgraph Workers["工作线程"]
            W1["Worker 1"]
            W2["Worker 2"]
            W3["Worker N"]
        end
    end

    subgraph Storage["存储层"]
        VDisk["virtual_disk.bin<br/>64KB 虚拟磁盘"]
    end

    Terminal --> SocketIO
    DiskViz --> SocketIO
    MemViz --> SocketIO
    ProcViz --> SocketIO
    
    SocketIO --> API
    API --> DiskMgr
    API --> FileSys
    API --> BufMgr
    API --> Sched
    
    DiskMgr --> VDisk
    FileSys --> DiskMgr
    BufMgr --> SAB
    BufMgr --> DiskMgr
    
    Sched --> SAB
    Sched --> W1
    Sched --> W2
    Sched --> W3
    
    W1 --> SAB
    W2 --> SAB
    W3 --> SAB
```

### 2.2 磁盘布局设计

```mermaid
graph LR
    subgraph Disk["虚拟磁盘 (64KB = 1024 × 64B)"]
        B0["Block 0<br/>Superblock"]
        B1["Block 1-2<br/>Bitmap"]
        B2["Block 3-66<br/>Inode Table<br/>(64个)"]
        B3["Block 67-1023<br/>Data Blocks<br/>(957个)"]
    end
    
    B0 --> B1 --> B2 --> B3
    
    style B0 fill:#c53030,color:#fff
    style B1 fill:#dd6b20,color:#fff
    style B2 fill:#d69e2e,color:#000
    style B3 fill:#3182ce,color:#fff
```

#### Superblock 结构 (64 Bytes)

| 偏移 | 大小 | 字段 | 说明 |
|:----:|:----:|:-----|:-----|
| 0 | 4B | magic | 魔数 0x4F53494D ("OSIM") |
| 4 | 4B | version | 文件系统版本 |
| 8 | 4B | blockSize | 块大小 (64) |
| 12 | 4B | blockCount | 块总数 (1024) |
| 16 | 4B | inodeCount | Inode 数量 (64) |
| 20 | 4B | dataStart | 数据区起始块 (67) |
| 24 | 4B | freeBlocks | 空闲块数量 |
| 28 | 4B | freeInodes | 空闲 Inode 数量 |
| 32 | 4B | createdAt | 创建时间戳 |
| 36 | 4B | mountedAt | 最后挂载时间 |
| 40-63 | 24B | reserved | 保留 |

#### Inode 结构 (64 Bytes)

| 偏移 | 大小 | 字段 | 说明 |
|:----:|:----:|:-----|:-----|
| 0-27 | 28B | name | 文件名 (UTF-8) |
| 28 | 4B | size | 文件大小 |
| 32 | 1B | type | 类型 (0=空闲, 1=文件, 2=目录) |
| 33 | 1B | flags | 标志位 |
| 34 | 4B | createdAt | 创建时间 |
| 38 | 4B | modifiedAt | 修改时间 |
| 42-61 | 20B | directBlocks | 10个直接块索引 (每个2B) |
| 62-63 | 2B | indirectBlock | 间接块索引 |

### 2.3 混合索引分配

```mermaid
graph TB
    subgraph Inode["Inode"]
        Meta["元数据<br/>name, size, time..."]
        Direct["直接块索引<br/>[0-9]"]
        Indirect["间接块索引"]
    end
    
    subgraph DirectBlocks["直接数据块"]
        D0["Data Block 0"]
        D1["Data Block 1"]
        D9["Data Block 9"]
    end
    
    subgraph IndirectBlock["间接索引块"]
        IT["索引表<br/>(32个块索引)"]
    end
    
    subgraph IndirectData["间接数据块"]
        ID0["Data Block 10"]
        ID1["Data Block 11"]
        ID31["Data Block 41"]
    end
    
    Direct --> D0
    Direct --> D1
    Direct -.-> D9
    
    Indirect --> IT
    IT --> ID0
    IT --> ID1
    IT -.-> ID31
    
    style Meta fill:#4a5568,color:#fff
    style Direct fill:#3182ce,color:#fff
    style Indirect fill:#805ad5,color:#fff
```

**容量计算：**
- 直接块：10 × 64B = 640 bytes
- 间接块：32 × 64B = 2,048 bytes
- **最大文件：2,688 bytes**

### 2.4 共享内存 IPC 设计

```mermaid
graph TB
    subgraph MainThread["主线程"]
        SAB["SharedArrayBuffer<br/>(640 bytes)"]
        BufMgr["BufferManager"]
        Sched["Scheduler"]
    end
    
    subgraph SharedMem["共享内存布局"]
        subgraph Control["控制区 (128B)"]
            Locks["Locks<br/>8 × Int32"]
            Status["PageStatus<br/>8 × Int32"]
            BlockMap["BlockMap<br/>8 × Int32"]
            Owner["Owner<br/>8 × Int32"]
        end
        subgraph Data["数据区 (512B)"]
            P0["Page 0<br/>64B"]
            P1["Page 1<br/>64B"]
            P7["Page 7<br/>64B"]
        end
    end
    
    subgraph Workers["Worker Threads"]
        W1["Worker 1<br/>(Process)"]
        W2["Worker 2<br/>(Process)"]
    end
    
    SAB --> Control
    SAB --> Data
    
    BufMgr --> SAB
    Sched --> W1
    Sched --> W2
    
    W1 <--> SAB
    W2 <--> SAB
    
    W1 <-.->|Atomics| W2
```

### 2.5 条件变量同步机制

```mermaid
sequenceDiagram
    participant W1 as Worker 1
    participant Lock as Atomics Lock
    participant W2 as Worker 2
    
    W1->>Lock: Atomics.compareExchange(UNLOCKED, LOCKED)
    Note over W1,Lock: 获取锁成功
    
    W2->>Lock: Atomics.compareExchange(UNLOCKED, LOCKED)
    Note over W2,Lock: 锁已被占用
    
    W2->>Lock: Atomics.wait(LOCKED)
    Note over W2: 进入等待状态
    
    W1->>Lock: 执行临界区操作
    W1->>Lock: Atomics.store(UNLOCKED)
    W1->>Lock: Atomics.notify(1)
    Note over W1,Lock: 释放锁并通知
    
    Lock-->>W2: 唤醒
    W2->>Lock: 重新尝试获取锁
```

### 2.6 时间片轮转调度

```mermaid
stateDiagram-v2
    [*] --> New: 创建进程
    New --> Ready: 初始化完成
    Ready --> Running: 调度选中
    Running --> Ready: 时间片用完
    Running --> Waiting: I/O请求
    Waiting --> Ready: I/O完成
    Running --> Terminated: 进程结束
    Terminated --> [*]
    
    note right of Running
        时间片 = 100ms
        每 10ms 检查一次
    end note
    
    note right of Ready
        FIFO 就绪队列
    end note
```

---

## 3. 实现细节

### 3.1 DiskManager 类

**核心职责：** 管理虚拟磁盘文件的底层 I/O 操作

```javascript
// 非阻塞读取块
async readBlock(blockIndex) {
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

// 非阻塞写入块
async writeBlock(blockIndex, data) {
  const handle = await fs.open(this.diskPath, 'r+');
  try {
    const offset = blockIndex * BLOCK_SIZE;
    await handle.write(data, 0, BLOCK_SIZE, offset);
  } finally {
    await handle.close();
  }
}
```

### 3.2 FileSystem 类

**核心职责：** 实现文件系统操作

#### 3.2.1 位示图操作

```javascript
// 查找空闲块
findFreeBlock() {
  for (let i = DATA_START; i < BLOCK_COUNT; i++) {
    if (!this.isBlockUsed(i)) {
      return i;
    }
  }
  return -1;  // 磁盘已满
}

// 检查块是否使用
isBlockUsed(blockIndex) {
  const byteIndex = Math.floor(blockIndex / 8);
  const bitIndex = blockIndex % 8;
  return (this.bitmapCache[byteIndex] & (1 << bitIndex)) !== 0;
}
```

#### 3.2.2 文件写入（混合索引）

```javascript
async write(filename, content) {
  const contentBuffer = Buffer.from(content, 'utf8');
  const blocksNeeded = Math.ceil(contentBuffer.length / BLOCK_SIZE);
  
  let bytesWritten = 0;
  let blockCount = 0;
  const indirectBlocks = [];

  while (bytesWritten < contentBuffer.length) {
    const newBlockIndex = await this.allocateBlock();
    
    // 写入数据
    const chunk = contentBuffer.slice(bytesWritten, bytesWritten + BLOCK_SIZE);
    await this.disk.writeBlock(newBlockIndex, chunk);
    
    // 记录块索引
    if (blockCount < INODE_DIRECT_COUNT) {
      inode.directBlocks[blockCount] = newBlockIndex;  // 直接块
    } else {
      indirectBlocks.push(newBlockIndex);  // 间接块
    }
    
    bytesWritten += BLOCK_SIZE;
    blockCount++;
  }
  
  // 写入间接索引块
  if (indirectBlocks.length > 0) {
    const indirectBlockIndex = await this.allocateBlock();
    const indirectData = Buffer.alloc(BLOCK_SIZE);
    indirectBlocks.forEach((idx, i) => {
      indirectData.writeUInt16LE(idx, i * 2);
    });
    await this.disk.writeBlock(indirectBlockIndex, indirectData);
    inode.indirectBlock = indirectBlockIndex;
  }
}
```

### 3.3 SharedMemory 类

**核心职责：** 管理 SharedArrayBuffer 共享内存

```javascript
class SharedMemory {
  constructor() {
    // 总大小: 控制区(128B) + 数据区(512B)
    this.buffer = new SharedArrayBuffer(640);
    
    // 创建视图
    this.int32View = new Int32Array(this.buffer, 0, 32);
    this.dataView = new Uint8Array(this.buffer, 128);
  }

  // 尝试获取锁 (使用 Atomics CAS)
  tryLock(pageIndex) {
    const idx = pageIndex;
    const oldValue = Atomics.compareExchange(
      this.int32View, idx, UNLOCKED, LOCKED
    );
    return oldValue === UNLOCKED;
  }

  // 释放锁并通知等待者
  unlock(pageIndex) {
    Atomics.store(this.int32View, pageIndex, UNLOCKED);
    Atomics.notify(this.int32View, pageIndex, 1);
  }
}
```

### 3.4 BufferManager 类

**核心职责：** 缓冲区管理与 LRU 替换

```javascript
// LRU 查找最近最少使用的页
findLRUPage() {
  let minTime = Infinity;
  let lruPage = 0;

  for (let i = 0; i < BUFFER_PAGE_COUNT; i++) {
    if (this.sharedMem.getPageStatus(i) === PAGE_EMPTY) continue;
    if (this.sharedMem.getLock(i) === LOCKED) continue;

    const accessTime = this.accessTime.get(i) || 0;
    if (accessTime < minTime) {
      minTime = accessTime;
      lruPage = i;
    }
  }
  return lruPage;
}

// 加载块到缓冲区
async loadBlock(blockIndex, processId) {
  // 1. 检查缓存命中
  let pageIndex = this.sharedMem.findPageByBlock(blockIndex);
  if (pageIndex !== -1) {
    this.touch(pageIndex);  // 更新访问时间
    return pageIndex;
  }

  // 2. 查找空闲页或 LRU 替换
  pageIndex = this.sharedMem.findFreePage();
  if (pageIndex === -1) {
    pageIndex = this.findLRUPage();
    if (this.sharedMem.getPageStatus(pageIndex) === PAGE_DIRTY) {
      await this.flushPage(pageIndex);  // 脏页写回
    }
  }

  // 3. 加载数据
  const blockData = await this.disk.readBlock(blockIndex);
  this.sharedMem.writePage(pageIndex, blockData);
  this.sharedMem.setPageStatus(pageIndex, PAGE_CLEAN);
  
  return pageIndex;
}
```

### 3.5 Scheduler 类

**核心职责：** 时间片轮转进程调度

```javascript
// 调度循环 (每 10ms 执行)
schedule() {
  // 检查当前进程时间片
  if (this.runningProcess !== null) {
    const pcb = this.processTable.get(this.runningProcess);
    pcb.timeSliceRemaining -= 10;
    pcb.cpuTime += 10;

    if (pcb.timeSliceRemaining <= 0) {
      // 时间片用完，让出 CPU
      pcb.worker.postMessage({ type: 'pause' });
      this.yieldProcess(this.runningProcess);
    }
  }

  // 选择下一个进程
  if (this.runningProcess === null && this.readyQueue.length > 0) {
    const nextPid = this.readyQueue.shift();
    const pcb = this.processTable.get(nextPid);
    
    pcb.state = PROCESS_STATE.RUNNING;
    pcb.timeSliceRemaining = this.timeSlice;
    this.runningProcess = nextPid;
    
    pcb.worker.postMessage({ type: 'resume' });
  }
}
```

### 3.6 ProcessWorker

**核心职责：** 模拟进程执行，使用共享内存进行 IPC

```javascript
// Worker 中获取锁 (可阻塞)
function acquireLock(pageIndex) {
  while (true) {
    const oldValue = Atomics.compareExchange(
      int32View, pageIndex, UNLOCKED, LOCKED
    );
    if (oldValue === UNLOCKED) return true;
    
    // 等待锁释放
    Atomics.wait(int32View, pageIndex, LOCKED, 100);
  }
}

// 访问共享内存
function accessSharedMemory(pageIndex) {
  if (acquireLock(pageIndex)) {
    try {
      const data = readPageData(pageIndex);
      // 修改数据...
      writePageData(pageIndex, newData);
      setPageStatus(pageIndex, PAGE_DIRTY);
    } finally {
      releaseLock(pageIndex);
    }
  }
}
```

---

## 4. 用户手册

### 4.1 系统启动

```bash
# 1. 安装后端依赖
cd server
npm install

# 2. 启动后端服务
npm run dev

# 3. 新开终端，安装前端依赖
cd client
npm install

# 4. 启动前端
npm run dev

# 5. 打开浏览器访问
http://localhost:5173
```

### 4.2 命令参考

#### 文件系统命令

| 命令 | 语法 | 说明 | 示例 |
|:----:|:-----|:-----|:-----|
| ls | `ls` | 列出所有文件 | `ls` |
| touch | `touch <文件名>` | 创建空文件 | `touch hello.txt` |
| rm | `rm <文件名>` | 删除文件 | `rm hello.txt` |
| write | `write <文件名> "内容"` | 写入文件 | `write hello.txt "Hello World"` |
| read | `read <文件名>` | 读取文件 | `read hello.txt` |
| cat | `cat <文件名>` | 显示文件内容 | `cat hello.txt` |
| stat | `stat <文件名>` | 显示文件详情 | `stat hello.txt` |

#### 磁盘管理命令

| 命令 | 语法 | 说明 | 示例 |
|:----:|:-----|:-----|:-----|
| format | `format` | 格式化磁盘 | `format` |
| status | `status` | 显示磁盘状态 | `status` |

#### 内存管理命令

| 命令 | 语法 | 说明 | 示例 |
|:----:|:-----|:-----|:-----|
| memory | `memory` | 显示缓冲区状态 | `memory` |
| flush | `flush` | 刷新脏页到磁盘 | `flush` |
| load | `load <块号>` | 加载块到缓冲区 | `load 67` |

#### 进程管理命令

| 命令 | 语法 | 说明 | 示例 |
|:----:|:-----|:-----|:-----|
| ps | `ps` | 显示进程列表 | `ps` |
| spawn | `spawn <名称>` | 创建进程 | `spawn worker1` |
| kill | `kill <PID>` | 终止进程 | `kill 1` |
| sched | `sched start\|stop` | 控制调度器 | `sched start` |

#### 其他命令

| 命令 | 说明 |
|:----:|:-----|
| help | 显示帮助信息 |
| clear | 清空终端 |

### 4.3 界面说明

#### 终端区域
- 输入命令后按 Enter 执行
- 按 Tab 键自动补全命令
- 按 ↑↓ 键浏览历史命令
- 命令高亮显示：蓝色=命令，黄色=字符串，橙色=数字

#### 磁盘可视化
- 32×32 网格表示 1024 个磁盘块
- 颜色含义：
  - 🔴 红色：Superblock
  - 🟠 橙色：Bitmap
  - 🟡 黄色：Inode
  - 🔵 蓝色：数据块
  - ⚫ 灰色：空闲块
- 悬停查看块详情
- 点击选中块

#### 内存可视化
- 8 个缓冲页，2×4 网格布局
- 状态标识：
  - 🟢 绿色边框：Clean（干净）
  - 🟡 黄色边框：Dirty（脏页）
  - ⚫ 灰色：Empty（空闲）
- 显示缓存的磁盘块号和所属进程

#### 进程可视化
- 显示调度器运行状态
- 当前运行进程及时间片进度
- 就绪队列可视化
- 进程列表及状态

### 4.4 使用示例

#### 示例 1：基本文件操作

```bash
# 创建文件
$ touch myfile.txt

# 写入内容
$ write myfile.txt "Hello, OS Simulator!"

# 查看文件列表
$ ls

# 读取文件内容
$ cat myfile.txt

# 查看文件详情
$ stat myfile.txt

# 删除文件
$ rm myfile.txt
```

#### 示例 2：内存管理

```bash
# 查看内存状态
$ memory

# 加载磁盘块到缓冲区
$ load 67
$ load 68
$ load 69

# 再次查看内存状态
$ memory

# 刷新脏页到磁盘
$ flush
```

#### 示例 3：进程调度

```bash
# 启动调度器
$ sched start

# 创建多个进程
$ spawn process1
$ spawn process2
$ spawn process3

# 查看进程状态
$ ps

# 终止进程
$ kill 1

# 停止调度器
$ sched stop
```

---

## 5. 测试用例

### 5.1 文件系统测试

| 测试用例 | 操作 | 预期结果 | 状态 |
|:--------:|:-----|:---------|:----:|
| TC-FS-01 | 创建文件 `touch test.txt` | 文件创建成功，ls 可见 | ✅ |
| TC-FS-02 | 写入内容 `write test.txt "Hello"` | 写入 5 字节成功 | ✅ |
| TC-FS-03 | 读取内容 `cat test.txt` | 显示 "Hello" | ✅ |
| TC-FS-04 | 删除文件 `rm test.txt` | 文件删除，块释放 | ✅ |
| TC-FS-05 | 写入大文件（超过直接块） | 使用间接块存储 | ✅ |
| TC-FS-06 | 格式化磁盘 `format` | 磁盘恢复初始状态 | ✅ |

### 5.2 内存管理测试

| 测试用例 | 操作 | 预期结果 | 状态 |
|:--------:|:-----|:---------|:----:|
| TC-MM-01 | 加载块到缓冲区 | 页状态变为 Clean | ✅ |
| TC-MM-02 | 写入数据到缓冲区 | 页状态变为 Dirty | ✅ |
| TC-MM-03 | 缓冲区满时加载新块 | LRU 页被替换 | ✅ |
| TC-MM-04 | 刷新脏页 | 脏页写回磁盘 | ✅ |
| TC-MM-05 | 缓存命中测试 | 直接返回缓存页 | ✅ |

### 5.3 进程管理测试

| 测试用例 | 操作 | 预期结果 | 状态 |
|:--------:|:-----|:---------|:----:|
| TC-PM-01 | 创建进程 `spawn p1` | 进程进入就绪队列 | ✅ |
| TC-PM-02 | 启动调度器 | 进程开始轮转执行 | ✅ |
| TC-PM-03 | 时间片用完 | 进程返回就绪队列 | ✅ |
| TC-PM-04 | 终止进程 `kill 1` | 进程状态变为终止 | ✅ |
| TC-PM-05 | 多进程共享内存访问 | 正确同步，无竞态 | ✅ |

### 5.4 综合测试

| 测试用例 | 场景 | 预期结果 | 状态 |
|:--------:|:-----|:---------|:----:|
| TC-INT-01 | 文件操作+磁盘可视化 | 实时更新块状态 | ✅ |
| TC-INT-02 | 进程访问共享内存 | 内存可视化实时更新 | ✅ |
| TC-INT-03 | 多客户端连接 | Socket.io 广播正常 | ✅ |
| TC-INT-04 | 服务器重启后磁盘持久化 | 文件数据保留 | ✅ |

---

## 6. 总结与展望

### 6.1 项目总结

本项目成功实现了一个基于 Web 的操作系统模拟器，涵盖了操作系统课程中的核心概念：

| 模块 | 实现技术 | 核心算法 |
|:----:|:---------|:---------|
| 文件系统 | Node.js fs.promises | Inode + 混合索引分配 |
| 空间管理 | 位示图 | Bitmap 位操作 |
| 内存管理 | SharedArrayBuffer | LRU 替换算法 |
| 进程调度 | Worker Threads | 时间片轮转 |
| 进程同步 | Atomics API | 条件变量 (wait/notify) |
| 实时通信 | Socket.io | 事件驱动 |

### 6.2 技术亮点

1. **真实的共享内存**：使用 `SharedArrayBuffer` 实现多线程间真正的共享内存，而非模拟
2. **原子操作同步**：使用 `Atomics.wait()` 和 `Atomics.notify()` 实现条件变量
3. **非阻塞 I/O**：使用 `fs.promises` 实现异步磁盘操作
4. **实时可视化**：Socket.io 双向通信，状态变化即时反映到界面

### 6.3 未来展望

| 方向 | 描述 |
|:----:|:-----|
| 目录支持 | 实现多级目录结构 |
| 文件权限 | 添加用户和权限管理 |
| 页面置换 | 实现更多置换算法 (FIFO, OPT, Clock) |
| 调度算法 | 添加优先级调度、多级反馈队列 |
| 死锁检测 | 实现银行家算法 |
| 性能监控 | 添加 CPU/内存使用率统计 |

### 6.4 心得体会

通过本项目的开发，深入理解了：

1. **文件系统设计**：Inode 如何索引数据块，混合索引如何平衡小文件和大文件的存储效率
2. **内存管理**：缓冲区的作用，LRU 算法如何减少磁盘 I/O
3. **进程调度**：时间片轮转如何实现 CPU 时间的公平分配
4. **并发控制**：条件变量如何协调多进程对共享资源的访问

---

<div align="center">

**--- 报告结束 ---**

*OS Simulator v1.0*

*2026年1月*

</div>

