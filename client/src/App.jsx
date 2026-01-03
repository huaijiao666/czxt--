/**
 * App 组件 - 操作系统模拟器主界面
 * 增强版布局：终端、磁盘、内存、进程四象限
 */

import React from 'react';
import { Terminal } from './components/Terminal';
import { DiskVisualization } from './components/DiskVisualization';
import { MemoryVisualization } from './components/MemoryVisualization';
import { ProcessVisualization } from './components/ProcessVisualization';
import { useSocket } from './hooks/useSocket';

function App() {
  const { 
    isConnected, 
    diskBlocks, 
    memoryPages, 
    schedulerStatus,
    sendCommand 
  } = useSocket();

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-gradient-to-br from-[#0a0e14] via-[#111827] to-[#0d1117]">
      {/* 顶部标题栏 */}
      <header className="shrink-0 px-4 py-3 border-b border-terminal-text/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold bg-gradient-to-r from-terminal-cyan to-terminal-blue bg-clip-text text-transparent">
              🖥️ OS Simulator
            </h1>
            <div className="hidden md:flex items-center gap-2 text-xs text-terminal-text/40">
              <span className="px-2 py-0.5 rounded bg-terminal-text/5">Block: 64B</span>
              <span className="px-2 py-0.5 rounded bg-terminal-text/5">Disk: 64KB</span>
              <span className="px-2 py-0.5 rounded bg-terminal-text/5">Inodes: 64</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className={`
              flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium
              ${isConnected 
                ? 'bg-terminal-green/10 text-terminal-green border border-terminal-green/20' 
                : 'bg-terminal-red/10 text-terminal-red border border-terminal-red/20'}
            `}>
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-terminal-green animate-pulse' : 'bg-terminal-red'}`}></span>
              {isConnected ? 'Kernel Connected' : 'Disconnected'}
            </div>
          </div>
        </div>
      </header>

      {/* 主布局区域 */}
      <main className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0 overflow-hidden">
        {/* 左侧: 终端 (占 7 列) */}
        <div className="lg:col-span-7 min-h-[300px] lg:min-h-0">
          <Terminal 
            onCommand={sendCommand} 
            isConnected={isConnected}
          />
        </div>

        {/* 右侧: 可视化面板 (占 5 列) */}
        <div className="lg:col-span-5 grid grid-rows-3 gap-4 min-h-[500px] lg:min-h-0">
          {/* 磁盘可视化 */}
          <div className="row-span-1 min-h-0">
            <DiskVisualization blocks={diskBlocks} />
          </div>

          {/* 内存可视化 */}
          <div className="row-span-1 min-h-0">
            <MemoryVisualization pages={memoryPages} />
          </div>

          {/* 进程可视化 */}
          <div className="row-span-1 min-h-0">
            <ProcessVisualization schedulerStatus={schedulerStatus} />
          </div>
        </div>
      </main>

      {/* 底部状态栏 */}
      <footer className="shrink-0 px-4 py-2 border-t border-terminal-text/10 flex items-center justify-between text-[10px] text-terminal-text/30">
        <div className="flex gap-4">
          <span>📁 文件系统: Inode + 混合索引</span>
          <span>🧠 缓冲区: LRU (8 Pages)</span>
          <span>⚙️ 调度: Round Robin (100ms)</span>
        </div>
        <div className="flex gap-4">
          <span>IPC: SharedArrayBuffer</span>
          <span>Sync: Atomics</span>
          <span className="text-terminal-cyan">v1.0</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
