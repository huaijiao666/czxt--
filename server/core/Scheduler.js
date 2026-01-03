/**
 * Scheduler - 进程调度器
 * ================================
 * 实现时间片轮转 (Round Robin) 调度算法
 * 使用 Worker Threads 模拟多进程
 */

import { Worker } from 'worker_threads';
import path from 'path';
import { fileURLToPath } from 'url';
import { TIME_SLICE } from './constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============ 进程状态 ============
export const PROCESS_STATE = {
  NEW: 'new',           // 新建
  READY: 'ready',       // 就绪
  RUNNING: 'running',   // 运行
  WAITING: 'waiting',   // 等待 (I/O)
  TERMINATED: 'terminated'  // 终止
};

/**
 * 进程控制块 (PCB)
 */
export class PCB {
  constructor(pid, name, priority = 0) {
    this.pid = pid;               // 进程ID
    this.name = name;             // 进程名称
    this.state = PROCESS_STATE.NEW;  // 进程状态
    this.priority = priority;     // 优先级
    this.createdAt = Date.now();  // 创建时间
    this.cpuTime = 0;             // 已使用的CPU时间
    this.waitTime = 0;            // 等待时间
    this.worker = null;           // Worker 线程引用
    this.timeSliceRemaining = TIME_SLICE;  // 剩余时间片
  }

  toJSON() {
    return {
      pid: this.pid,
      name: this.name,
      state: this.state,
      priority: this.priority,
      createdAt: this.createdAt,
      cpuTime: this.cpuTime,
      waitTime: this.waitTime,
      timeSliceRemaining: this.timeSliceRemaining
    };
  }
}

/**
 * Scheduler 类
 * 时间片轮转调度器
 */
export class Scheduler {
  constructor(sharedBuffer, onStatusChange = null) {
    this.sharedBuffer = sharedBuffer;
    this.onStatusChange = onStatusChange;
    
    // 进程表
    this.processTable = new Map();
    
    // 就绪队列
    this.readyQueue = [];
    
    // 当前运行的进程
    this.runningProcess = null;
    
    // 进程ID计数器
    this.nextPid = 1;
    
    // 调度器状态
    this.isRunning = false;
    this.schedulerInterval = null;
    
    // 时间片 (毫秒)
    this.timeSlice = TIME_SLICE;
    
    console.log(`⚙️ 调度器初始化完成 (时间片: ${this.timeSlice}ms)`);
  }

  /**
   * 创建新进程
   * @param {string} name - 进程名称
   * @param {object} task - 任务参数
   */
  createProcess(name, task = {}) {
    const pid = this.nextPid++;
    const pcb = new PCB(pid, name);
    
    this.processTable.set(pid, pcb);
    
    // 将进程放入就绪队列
    pcb.state = PROCESS_STATE.READY;
    this.readyQueue.push(pid);
    
    console.log(`📋 创建进程: PID=${pid}, Name=${name}`);
    this.notifyStatusChange();
    
    return pcb;
  }

  /**
   * 创建带 Worker 的进程
   * @param {string} name - 进程名称
   * @param {string} scriptPath - Worker 脚本路径
   * @param {object} workerData - 传递给 Worker 的数据
   */
  createWorkerProcess(name, scriptPath, workerData = {}) {
    const pid = this.nextPid++;
    const pcb = new PCB(pid, name);
    
    // 创建 Worker 线程
    const worker = new Worker(scriptPath, {
      workerData: {
        pid: pid,
        sharedBuffer: this.sharedBuffer,
        ...workerData
      }
    });

    // 设置 Worker 事件处理
    worker.on('message', (msg) => {
      this.handleWorkerMessage(pid, msg);
    });

    worker.on('error', (error) => {
      console.error(`❌ 进程 ${pid} 错误:`, error.message);
      this.terminateProcess(pid);
    });

    worker.on('exit', (code) => {
      console.log(`🏁 进程 ${pid} 退出, code=${code}`);
      this.terminateProcess(pid);
    });

    pcb.worker = worker;
    pcb.state = PROCESS_STATE.READY;
    
    this.processTable.set(pid, pcb);
    this.readyQueue.push(pid);
    
    console.log(`📋 创建 Worker 进程: PID=${pid}, Name=${name}`);
    this.notifyStatusChange();
    
    return pcb;
  }

  /**
   * 处理 Worker 消息
   */
  handleWorkerMessage(pid, msg) {
    const pcb = this.processTable.get(pid);
    if (!pcb) return;

    switch (msg.type) {
      case 'yield':
        // 进程主动让出 CPU
        console.log(`⏸️ 进程 ${pid} 让出 CPU`);
        this.yieldProcess(pid);
        break;

      case 'io_request':
        // 进程请求 I/O，进入等待状态
        console.log(`⏳ 进程 ${pid} 等待 I/O`);
        pcb.state = PROCESS_STATE.WAITING;
        if (this.runningProcess === pid) {
          this.runningProcess = null;
        }
        this.notifyStatusChange();
        break;

      case 'io_complete':
        // I/O 完成，进程返回就绪队列
        console.log(`✅ 进程 ${pid} I/O 完成`);
        if (pcb.state === PROCESS_STATE.WAITING) {
          pcb.state = PROCESS_STATE.READY;
          this.readyQueue.push(pid);
          this.notifyStatusChange();
        }
        break;

      case 'log':
        console.log(`[P${pid}] ${msg.message}`);
        break;

      case 'done':
        // 进程完成
        console.log(`🏁 进程 ${pid} 完成任务`);
        this.terminateProcess(pid);
        break;

      default:
        console.log(`📨 进程 ${pid} 消息:`, msg);
    }
  }

  /**
   * 进程让出 CPU (时间片用完或主动让出)
   */
  yieldProcess(pid) {
    const pcb = this.processTable.get(pid);
    if (!pcb) return;

    if (pcb.state === PROCESS_STATE.RUNNING) {
      pcb.state = PROCESS_STATE.READY;
      pcb.timeSliceRemaining = this.timeSlice;  // 重置时间片
      this.readyQueue.push(pid);
    }

    if (this.runningProcess === pid) {
      this.runningProcess = null;
    }

    this.notifyStatusChange();
  }

  /**
   * 终止进程
   */
  terminateProcess(pid) {
    const pcb = this.processTable.get(pid);
    if (!pcb) return;

    pcb.state = PROCESS_STATE.TERMINATED;

    // 终止 Worker
    if (pcb.worker) {
      pcb.worker.terminate();
      pcb.worker = null;
    }

    // 从就绪队列移除
    const queueIndex = this.readyQueue.indexOf(pid);
    if (queueIndex !== -1) {
      this.readyQueue.splice(queueIndex, 1);
    }

    // 如果是当前运行进程
    if (this.runningProcess === pid) {
      this.runningProcess = null;
    }

    console.log(`🛑 进程 ${pid} 已终止`);
    this.notifyStatusChange();
  }

  /**
   * 调度 - 选择下一个要运行的进程
   */
  schedule() {
    // 如果有进程正在运行，检查时间片
    if (this.runningProcess !== null) {
      const pcb = this.processTable.get(this.runningProcess);
      if (pcb && pcb.state === PROCESS_STATE.RUNNING) {
        pcb.timeSliceRemaining -= 10;  // 减少时间片 (10ms 一次调度)
        pcb.cpuTime += 10;

        if (pcb.timeSliceRemaining <= 0) {
          // 时间片用完，让出 CPU
          console.log(`⏰ 进程 ${this.runningProcess} 时间片用完`);
          
          // 通知 Worker 暂停
          if (pcb.worker) {
            pcb.worker.postMessage({ type: 'pause' });
          }
          
          this.yieldProcess(this.runningProcess);
        }
      }
    }

    // 如果没有运行进程，从就绪队列选择
    if (this.runningProcess === null && this.readyQueue.length > 0) {
      const nextPid = this.readyQueue.shift();
      const pcb = this.processTable.get(nextPid);
      
      if (pcb && pcb.state === PROCESS_STATE.READY) {
        pcb.state = PROCESS_STATE.RUNNING;
        pcb.timeSliceRemaining = this.timeSlice;
        this.runningProcess = nextPid;
        
        console.log(`▶️ 调度进程 ${nextPid} 运行`);
        
        // 通知 Worker 继续执行
        if (pcb.worker) {
          pcb.worker.postMessage({ type: 'resume' });
        }
        
        this.notifyStatusChange();
      }
    }

    // 更新等待进程的等待时间
    for (const pid of this.readyQueue) {
      const pcb = this.processTable.get(pid);
      if (pcb) {
        pcb.waitTime += 10;
      }
    }
  }

  /**
   * 启动调度器
   */
  start() {
    if (this.isRunning) return;
    
    this.isRunning = true;
    this.schedulerInterval = setInterval(() => {
      this.schedule();
    }, 10);  // 每 10ms 调度一次
    
    console.log('🚀 调度器已启动');
  }

  /**
   * 停止调度器
   */
  stop() {
    if (!this.isRunning) return;
    
    this.isRunning = false;
    if (this.schedulerInterval) {
      clearInterval(this.schedulerInterval);
      this.schedulerInterval = null;
    }
    
    console.log('⏹️ 调度器已停止');
  }

  /**
   * 获取调度器状态
   */
  getStatus() {
    const processes = [];
    for (const [pid, pcb] of this.processTable) {
      processes.push(pcb.toJSON());
    }

    return {
      isRunning: this.isRunning,
      runningProcess: this.runningProcess,
      readyQueue: [...this.readyQueue],
      processes: processes,
      totalProcesses: this.processTable.size,
      activeProcesses: processes.filter(p => p.state !== PROCESS_STATE.TERMINATED).length
    };
  }

  /**
   * 通知状态变化
   */
  notifyStatusChange() {
    if (this.onStatusChange) {
      this.onStatusChange(this.getStatus());
    }
  }

  /**
   * 清理所有进程
   */
  async cleanup() {
    this.stop();
    
    for (const [pid, pcb] of this.processTable) {
      if (pcb.worker) {
        pcb.worker.terminate();
      }
    }
    
    this.processTable.clear();
    this.readyQueue = [];
    this.runningProcess = null;
    
    console.log('🧹 调度器已清理');
  }
}

export default Scheduler;

