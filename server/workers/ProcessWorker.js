/**
 * ProcessWorker - 进程工作线程
 * ================================
 * 模拟进程执行，使用共享内存进行 IPC
 * 使用 Atomics 进行同步
 */

import { parentPort, workerData } from 'worker_threads';

// 获取传入的数据
const { pid, sharedBuffer, task } = workerData;

// ============ 共享内存布局常量 ============
const CTRL_SIZE = 128;
const LOCK_OFFSET = 0;
const PAGE_STATUS_OFFSET = 32;
const PAGE_BLOCK_OFFSET = 64;
const PAGE_OWNER_OFFSET = 96;
const DATA_OFFSET = CTRL_SIZE;
const BUFFER_PAGE_SIZE = 64;
const BUFFER_PAGE_COUNT = 8;

// 状态常量
const PAGE_EMPTY = 0;
const PAGE_CLEAN = 1;
const PAGE_DIRTY = 2;
const UNLOCKED = 0;
const LOCKED = 1;

// 创建共享内存视图
const int32View = new Int32Array(sharedBuffer, 0, CTRL_SIZE / 4);
const dataView = new Uint8Array(sharedBuffer, DATA_OFFSET);

// 进程状态
let isPaused = false;
let isTerminated = false;

// ============ 共享内存访问函数 ============

/**
 * 获取锁 (阻塞)
 */
function acquireLock(pageIndex) {
  const lockIdx = (LOCK_OFFSET / 4) + pageIndex;
  
  while (true) {
    // 尝试获取锁
    const oldValue = Atomics.compareExchange(int32View, lockIdx, UNLOCKED, LOCKED);
    if (oldValue === UNLOCKED) {
      return true;  // 获取成功
    }
    
    // 等待锁释放
    const result = Atomics.wait(int32View, lockIdx, LOCKED, 100);
    if (result === 'timed-out' && isTerminated) {
      return false;
    }
  }
}

/**
 * 释放锁
 */
function releaseLock(pageIndex) {
  const lockIdx = (LOCK_OFFSET / 4) + pageIndex;
  Atomics.store(int32View, lockIdx, UNLOCKED);
  Atomics.notify(int32View, lockIdx, 1);
}

/**
 * 获取页状态
 */
function getPageStatus(pageIndex) {
  const statusIdx = (PAGE_STATUS_OFFSET / 4) + pageIndex;
  return Atomics.load(int32View, statusIdx);
}

/**
 * 设置页状态
 */
function setPageStatus(pageIndex, status) {
  const statusIdx = (PAGE_STATUS_OFFSET / 4) + pageIndex;
  Atomics.store(int32View, statusIdx, status);
}

/**
 * 获取页对应的块索引
 */
function getPageBlock(pageIndex) {
  const blockIdx = (PAGE_BLOCK_OFFSET / 4) + pageIndex;
  return Atomics.load(int32View, blockIdx);
}

/**
 * 获取页所属进程
 */
function getPageOwner(pageIndex) {
  const ownerIdx = (PAGE_OWNER_OFFSET / 4) + pageIndex;
  return Atomics.load(int32View, ownerIdx);
}

/**
 * 设置页所属进程
 */
function setPageOwner(pageIndex, processId) {
  const ownerIdx = (PAGE_OWNER_OFFSET / 4) + pageIndex;
  Atomics.store(int32View, ownerIdx, processId);
}

/**
 * 读取页数据
 */
function readPageData(pageIndex) {
  const offset = pageIndex * BUFFER_PAGE_SIZE;
  return dataView.slice(offset, offset + BUFFER_PAGE_SIZE);
}

/**
 * 写入页数据
 */
function writePageData(pageIndex, data) {
  const offset = pageIndex * BUFFER_PAGE_SIZE;
  for (let i = 0; i < Math.min(data.length, BUFFER_PAGE_SIZE); i++) {
    dataView[offset + i] = data[i];
  }
}

// ============ 进程工具函数 ============

/**
 * 发送日志消息
 */
function log(message) {
  parentPort.postMessage({ type: 'log', message });
}

/**
 * 主动让出 CPU
 */
function yieldCPU() {
  parentPort.postMessage({ type: 'yield' });
}

/**
 * 请求 I/O 操作
 */
function requestIO() {
  parentPort.postMessage({ type: 'io_request' });
}

/**
 * I/O 完成
 */
function completeIO() {
  parentPort.postMessage({ type: 'io_complete' });
}

/**
 * 进程完成
 */
function done() {
  parentPort.postMessage({ type: 'done' });
  isTerminated = true;
}

/**
 * 等待直到未暂停
 */
async function waitIfPaused() {
  while (isPaused && !isTerminated) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

// ============ 条件变量实现 ============

/**
 * 条件变量 - 等待
 * @param {number} conditionIndex - 条件变量索引 (使用锁数组)
 * @param {number} expectedValue - 期望的值
 * @param {number} timeout - 超时时间 (ms)
 */
function conditionWait(conditionIndex, expectedValue, timeout = 1000) {
  const idx = (LOCK_OFFSET / 4) + conditionIndex;
  const result = Atomics.wait(int32View, idx, expectedValue, timeout);
  return result;  // 'ok', 'not-equal', 'timed-out'
}

/**
 * 条件变量 - 通知
 * @param {number} conditionIndex - 条件变量索引
 * @param {number} count - 唤醒的线程数
 */
function conditionNotify(conditionIndex, count = 1) {
  const idx = (LOCK_OFFSET / 4) + conditionIndex;
  return Atomics.notify(int32View, idx, count);
}

// ============ 示例任务执行 ============

/**
 * 执行示例任务
 */
async function executeTask() {
  log(`进程 ${pid} 开始执行`);
  
  const iterations = task?.iterations || 5;
  
  for (let i = 0; i < iterations; i++) {
    await waitIfPaused();
    if (isTerminated) break;
    
    log(`进程 ${pid} 执行第 ${i + 1}/${iterations} 步`);
    
    // 模拟一些工作
    let sum = 0;
    for (let j = 0; j < 100000; j++) {
      sum += j;
    }
    
    // 尝试访问共享内存
    const targetPage = pid % BUFFER_PAGE_COUNT;
    
    if (acquireLock(targetPage)) {
      try {
        log(`进程 ${pid} 获得 Page ${targetPage} 的锁`);
        
        // 读取当前数据
        const data = readPageData(targetPage);
        
        // 修改数据 (简单增加计数)
        const newData = new Uint8Array(BUFFER_PAGE_SIZE);
        newData[0] = (data[0] + 1) % 256;
        newData[1] = pid;
        
        // 写回
        writePageData(targetPage, newData);
        setPageStatus(targetPage, PAGE_DIRTY);
        setPageOwner(targetPage, pid);
        
        log(`进程 ${pid} 更新 Page ${targetPage}, 计数: ${newData[0]}`);
      } finally {
        releaseLock(targetPage);
      }
    }
    
    // 模拟时间消耗，并可能让出 CPU
    await new Promise(resolve => setTimeout(resolve, 50));
    
    // 每隔一步让出 CPU
    if (i % 2 === 1) {
      yieldCPU();
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }
  
  log(`进程 ${pid} 执行完毕`);
  done();
}

// ============ 消息处理 ============

parentPort.on('message', (msg) => {
  switch (msg.type) {
    case 'pause':
      isPaused = true;
      log(`进程 ${pid} 已暂停`);
      break;
      
    case 'resume':
      isPaused = false;
      log(`进程 ${pid} 已恢复`);
      break;
      
    case 'terminate':
      isTerminated = true;
      log(`进程 ${pid} 收到终止信号`);
      break;
      
    case 'execute':
      // 执行自定义任务
      executeTask().catch(err => {
        log(`进程 ${pid} 执行错误: ${err.message}`);
      });
      break;
  }
});

// ============ 启动 ============

log(`进程 ${pid} Worker 已创建`);

// 如果有任务，自动开始执行
if (task && task.autoStart) {
  executeTask().catch(err => {
    log(`进程 ${pid} 执行错误: ${err.message}`);
  });
}

