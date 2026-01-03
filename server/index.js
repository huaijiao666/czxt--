/**
 * OS Simulator - 后端服务入口
 * ================================
 * Express + Socket.io 服务器
 * 作为操作系统内核的 API 网关
 */

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { DiskManager } from './core/DiskManager.js';
import { FileSystem } from './core/FileSystem.js';
import { SharedMemory } from './core/SharedMemory.js';
import { BufferManager } from './core/BufferManager.js';
import { Scheduler } from './core/Scheduler.js';
import { BLOCK_COUNT, DATA_START } from './core/constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============ 服务器配置 ============
const PORT = process.env.PORT || 3001;
const app = express();
const httpServer = createServer(app);

// 配置 CORS
app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  methods: ['GET', 'POST']
}));
app.use(express.json());

// ============ Socket.io 配置 ============
const io = new Server(httpServer, {
  cors: {
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST']
  }
});

// ============ 初始化核心组件 ============
const diskManager = new DiskManager();
const fileSystem = new FileSystem(diskManager);
const sharedMemory = new SharedMemory();
let bufferManager = null;
let scheduler = null;

// ============ REST API 路由 ============

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'OS Simulator 内核运行中' });
});

// 获取磁盘状态
app.get('/api/disk/status', async (req, res) => {
  try {
    const status = await diskManager.getStatus();
    res.json({ success: true, data: status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 获取块状态 (用于可视化)
app.get('/api/disk/blocks', async (req, res) => {
  try {
    const blocks = await diskManager.getBlockStatus();
    res.json({ success: true, data: blocks });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 格式化磁盘
app.post('/api/disk/format', async (req, res) => {
  try {
    await diskManager.formatDisk();
    const status = await diskManager.getStatus();

    // 广播磁盘状态更新
    io.emit('disk:updated', await diskManager.getBlockStatus());

    res.json({ success: true, message: '磁盘格式化完成', data: status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============ Socket.io 事件处理 ============
io.on('connection', (socket) => {
  console.log(`🔌 客户端连接: ${socket.id}`);

  // 发送初始状态
  (async () => {
    try {
      const blocks = await diskManager.getBlockStatus();
      socket.emit('disk:status', blocks);
      
      // 发送内存状态
      const memoryStatus = sharedMemory.getAllPageStatus();
      socket.emit('memory:status', memoryStatus);
      
      // 发送调度器状态
      if (scheduler) {
        socket.emit('scheduler:status', scheduler.getStatus());
      }
    } catch (error) {
      console.error('发送初始状态失败:', error.message);
    }
  })();

  // 处理命令请求
  socket.on('command', async (data) => {
    console.log(`📝 收到命令: ${data.cmd}`);

    try {
      const result = await handleCommand(data.cmd);
      socket.emit('command:result', result);

      // 如果命令修改了磁盘，广播更新
      if (result.diskChanged) {
        const blocks = await diskManager.getBlockStatus();
        io.emit('disk:updated', blocks);
      }
      
      // 广播内存状态更新
      if (result.memoryChanged) {
        const memoryStatus = sharedMemory.getAllPageStatus();
        io.emit('memory:updated', memoryStatus);
      }
      
      // 广播调度器状态更新
      if (result.schedulerChanged && scheduler) {
        io.emit('scheduler:status', scheduler.getStatus());
      }
    } catch (error) {
      socket.emit('command:result', {
        success: false,
        output: `错误: ${error.message}`
      });
    }
  });

  // 请求磁盘状态
  socket.on('disk:request', async () => {
    try {
      const blocks = await diskManager.getBlockStatus();
      socket.emit('disk:status', blocks);
    } catch (error) {
      console.error('获取磁盘状态失败:', error.message);
    }
  });
  
  // 请求内存状态
  socket.on('memory:request', () => {
    try {
      const memoryStatus = sharedMemory.getAllPageStatus();
      socket.emit('memory:status', memoryStatus);
    } catch (error) {
      console.error('获取内存状态失败:', error.message);
    }
  });
  
  // 请求调度器状态
  socket.on('scheduler:request', () => {
    if (scheduler) {
      socket.emit('scheduler:status', scheduler.getStatus());
    }
  });

  socket.on('disconnect', () => {
    console.log(`🔌 客户端断开: ${socket.id}`);
  });
});

// ============ 命令处理器 ============
async function handleCommand(cmdLine) {
  const parts = cmdLine.trim().split(/\s+/);
  const cmd = parts[0]?.toLowerCase();
  const args = parts.slice(1);

  switch (cmd) {
    case 'help':
      return {
        success: true,
        output: `
可用命令:
  === 文件系统 ===
  ls                - 列出所有文件
  touch <文件名>    - 创建空文件
  rm <文件名>       - 删除文件
  write <文件名> "内容" - 写入文件
  read/cat <文件名> - 读取文件内容
  stat <文件名>     - 显示文件信息
  
  === 磁盘管理 ===
  format            - 格式化磁盘
  status            - 显示磁盘状态
  
  === 内存管理 ===
  memory            - 显示内存缓冲区状态
  flush             - 将所有脏页写回磁盘
  load <块号>       - 加载磁盘块到缓冲区
  
  === 进程管理 ===
  ps                - 显示进程列表
  spawn <名称>      - 创建新进程
  kill <PID>        - 终止进程
  sched start       - 启动调度器
  sched stop        - 停止调度器
  
  === 其他 ===
  clear             - 清空终端
  help              - 显示帮助信息
        `.trim(),
        diskChanged: false
      };

    case 'format':
      await diskManager.formatDisk();
      return {
        success: true,
        output: '✅ 磁盘格式化完成',
        diskChanged: true
      };

    case 'status':
      const status = await diskManager.getStatus();
      return {
        success: true,
        output: `
磁盘状态:
  魔数: 0x${status.magic}
  版本: ${status.version}
  块大小: ${status.blockSize} bytes
  块总数: ${status.blockCount}
  Inode数: ${status.inodeCount}
  空闲块: ${status.freeBlocks}
  空闲Inode: ${status.freeInodes}
  创建时间: ${status.createdAt.toLocaleString()}
        `.trim(),
        diskChanged: false
      };

    case 'clear':
      return {
        success: true,
        output: '\x1Bc',  // 清屏转义序列
        diskChanged: false,
        isClear: true
      };

    case 'ls': {
      const result = await fileSystem.ls();
      if (result.files.length === 0) {
        return {
          success: true,
          output: '(空目录)',
          diskChanged: false
        };
      }
      
      const header = `${'文件名'.padEnd(20)} ${'大小'.padEnd(10)} ${'修改时间'}`;
      const divider = '-'.repeat(50);
      const lines = result.files.map(f => {
        const name = f.name.padEnd(20);
        const size = `${f.size} B`.padEnd(10);
        const time = f.modifiedAt.toLocaleString('zh-CN');
        return `${name} ${size} ${time}`;
      });
      
      return {
        success: true,
        output: [header, divider, ...lines].join('\n'),
        diskChanged: false
      };
    }

    case 'touch': {
      if (args.length === 0) {
        return { success: false, output: '用法: touch <文件名>', diskChanged: false };
      }
      const filename = args[0];
      const result = await fileSystem.touch(filename);
      return {
        success: result.success,
        output: result.message,
        diskChanged: result.success
      };
    }

    case 'rm': {
      if (args.length === 0) {
        return { success: false, output: '用法: rm <文件名>', diskChanged: false };
      }
      const filename = args[0];
      const result = await fileSystem.rm(filename);
      return {
        success: result.success,
        output: result.message,
        diskChanged: result.success
      };
    }

    case 'write': {
      if (args.length < 2) {
        return { success: false, output: '用法: write <文件名> "内容"', diskChanged: false };
      }
      const filename = args[0];
      // 解析引号中的内容
      const contentMatch = cmdLine.match(/write\s+\S+\s+["'](.*)["']/s) 
                        || cmdLine.match(/write\s+\S+\s+(.*)/s);
      if (!contentMatch) {
        return { success: false, output: '用法: write <文件名> "内容"', diskChanged: false };
      }
      const content = contentMatch[1];
      const result = await fileSystem.write(filename, content);
      return {
        success: result.success,
        output: result.message,
        diskChanged: result.success
      };
    }

    case 'read':
    case 'cat': {
      if (args.length === 0) {
        return { success: false, output: `用法: ${cmd} <文件名>`, diskChanged: false };
      }
      const filename = args[0];
      const result = await fileSystem.read(filename);
      if (!result.success) {
        return { success: false, output: result.message, diskChanged: false };
      }
      return {
        success: true,
        output: result.content || '(空文件)',
        diskChanged: false
      };
    }

    case 'stat': {
      if (args.length === 0) {
        return { success: false, output: '用法: stat <文件名>', diskChanged: false };
      }
      const filename = args[0];
      const result = await fileSystem.stat(filename);
      if (!result.success) {
        return { success: false, output: result.message, diskChanged: false };
      }
      
      const info = result.info;
      const blockList = info.blocks.map(b => `    ${b.type}: Block ${b.index}`).join('\n');
      
      return {
        success: true,
        output: `
文件: ${info.name}
  类型: ${info.type}
  大小: ${info.size} bytes
  Inode: ${info.inode}
  块数: ${info.blockCount}
  创建时间: ${info.createdAt.toLocaleString('zh-CN')}
  修改时间: ${info.modifiedAt.toLocaleString('zh-CN')}
  块列表:
${blockList || '    (无)'}
        `.trim(),
        diskChanged: false
      };
    }

    // ============ 内存管理命令 ============
    case 'memory': {
      const status = bufferManager.getStatus();
      const pageLines = status.pages.map(p => {
        const blockInfo = p.blockIndex >= 0 ? `Block ${p.blockIndex}` : '空';
        const ownerInfo = p.processId >= 0 ? `P${p.processId}` : '-';
        const statusLabel = p.status === 'empty' ? '空闲' : p.dirty ? '脏' : '干净';
        return `  Page ${p.id}: ${statusLabel.padEnd(4)} | ${blockInfo.padEnd(10)} | 进程: ${ownerInfo}`;
      });
      
      return {
        success: true,
        output: `
内存缓冲区状态:
  总页数: 8  |  已用: ${status.usedPages}  |  空闲: ${status.freePages}  |  脏页: ${status.dirtyPages}
  LRU 顺序: [${status.lruOrder.join(', ')}]
  
${pageLines.join('\n')}
        `.trim(),
        diskChanged: false,
        memoryChanged: true
      };
    }

    case 'flush': {
      await bufferManager.flushAll();
      return {
        success: true,
        output: '✅ 所有脏页已写回磁盘',
        diskChanged: true,
        memoryChanged: true
      };
    }

    case 'load': {
      if (args.length === 0) {
        return { success: false, output: '用法: load <块号>', diskChanged: false };
      }
      const blockIndex = parseInt(args[0], 10);
      if (isNaN(blockIndex) || blockIndex < 0 || blockIndex >= 1024) {
        return { success: false, output: '无效的块号 (0-1023)', diskChanged: false };
      }
      
      const pageIndex = await bufferManager.loadBlock(blockIndex, -1);
      if (pageIndex === -1) {
        return { success: false, output: '加载失败', diskChanged: false };
      }
      
      return {
        success: true,
        output: `✅ Block ${blockIndex} 已加载到 Page ${pageIndex}`,
        diskChanged: false,
        memoryChanged: true
      };
    }

    // ============ 进程管理命令 ============
    case 'ps': {
      const status = scheduler.getStatus();
      
      if (status.processes.length === 0) {
        return {
          success: true,
          output: '(无进程)',
          diskChanged: false
        };
      }
      
      const header = `${'PID'.padEnd(5)} ${'名称'.padEnd(15)} ${'状态'.padEnd(12)} ${'CPU时间'}`;
      const divider = '-'.repeat(50);
      const lines = status.processes.map(p => {
        const stateLabels = {
          'new': '新建',
          'ready': '就绪',
          'running': '运行中',
          'waiting': '等待',
          'terminated': '已终止'
        };
        return `${String(p.pid).padEnd(5)} ${p.name.padEnd(15)} ${(stateLabels[p.state] || p.state).padEnd(12)} ${p.cpuTime}ms`;
      });
      
      return {
        success: true,
        output: `
调度器: ${status.isRunning ? '运行中' : '已停止'}
就绪队列: [${status.readyQueue.join(', ')}]
当前运行: ${status.runningProcess !== null ? `PID ${status.runningProcess}` : '无'}

${header}
${divider}
${lines.join('\n')}
        `.trim(),
        diskChanged: false,
        schedulerChanged: true
      };
    }

    case 'spawn': {
      if (args.length === 0) {
        return { success: false, output: '用法: spawn <进程名称>', diskChanged: false };
      }
      const name = args[0];
      const workerPath = path.join(__dirname, 'workers', 'ProcessWorker.js');
      
      const pcb = scheduler.createWorkerProcess(name, workerPath, {
        task: { iterations: 5, autoStart: true }
      });
      
      return {
        success: true,
        output: `✅ 创建进程: PID=${pcb.pid}, Name=${name}`,
        diskChanged: false,
        memoryChanged: true,
        schedulerChanged: true
      };
    }

    case 'kill': {
      if (args.length === 0) {
        return { success: false, output: '用法: kill <PID>', diskChanged: false };
      }
      const pid = parseInt(args[0], 10);
      if (isNaN(pid)) {
        return { success: false, output: '无效的 PID', diskChanged: false };
      }
      
      scheduler.terminateProcess(pid);
      await bufferManager.releaseProcessPages(pid);
      
      return {
        success: true,
        output: `✅ 进程 ${pid} 已终止`,
        diskChanged: false,
        memoryChanged: true,
        schedulerChanged: true
      };
    }

    case 'sched': {
      const action = args[0]?.toLowerCase();
      
      if (action === 'start') {
        scheduler.start();
        return {
          success: true,
          output: '✅ 调度器已启动',
          diskChanged: false,
          schedulerChanged: true
        };
      } else if (action === 'stop') {
        scheduler.stop();
        return {
          success: true,
          output: '✅ 调度器已停止',
          diskChanged: false,
          schedulerChanged: true
        };
      } else {
        return {
          success: false,
          output: '用法: sched start|stop',
          diskChanged: false
        };
      }
    }

    default:
      if (!cmd) {
        return { success: true, output: '', diskChanged: false };
      }
      return {
        success: false,
        output: `未知命令: ${cmd}。输入 'help' 查看可用命令。`,
        diskChanged: false
      };
  }
}

// ============ 启动服务器 ============
async function start() {
  console.log('');
  console.log('╔════════════════════════════════════════╗');
  console.log('║     🖥️  OS Simulator - 操作系统模拟器   ║');
  console.log('╚════════════════════════════════════════╝');
  console.log('');

  try {
    // 初始化磁盘管理器
    await diskManager.init();
    
    // 初始化缓冲区管理器
    bufferManager = new BufferManager(sharedMemory, diskManager);
    
    // 初始化调度器 (带状态变化回调)
    scheduler = new Scheduler(sharedMemory.getBuffer(), (status) => {
      io.emit('scheduler:status', status);
      io.emit('memory:updated', sharedMemory.getAllPageStatus());
    });
    
    console.log('');

    // 启动 HTTP 服务器
    httpServer.listen(PORT, () => {
      console.log(`🚀 服务器运行在 http://localhost:${PORT}`);
      console.log(`📡 Socket.io 已就绪`);
      console.log('');
      console.log('等待前端连接...');
    });

  } catch (error) {
    console.error('❌ 启动失败:', error.message);
    process.exit(1);
  }
}

// 优雅关闭
process.on('SIGINT', async () => {
  console.log('\n正在关闭服务器...');
  if (scheduler) {
    await scheduler.cleanup();
  }
  if (bufferManager) {
    await bufferManager.flushAll();
  }
  await diskManager.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n正在关闭服务器...');
  if (scheduler) {
    await scheduler.cleanup();
  }
  if (bufferManager) {
    await bufferManager.flushAll();
  }
  await diskManager.close();
  process.exit(0);
});

// 启动
start();

