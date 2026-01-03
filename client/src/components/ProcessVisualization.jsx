/**
 * ProcessVisualization 组件 - 进程可视化
 * 显示进程状态、调度器队列、时间片信息
 */

import React, { useMemo } from 'react';

export function ProcessVisualization({ schedulerStatus }) {
  const status = schedulerStatus || {
    isRunning: false,
    runningProcess: null,
    readyQueue: [],
    processes: [],
    totalProcesses: 0,
    activeProcesses: 0
  };

  // 进程状态颜色
  const stateColors = {
    new: { bg: 'bg-blue-500/20', text: 'text-blue-400', label: '新建' },
    ready: { bg: 'bg-yellow-500/20', text: 'text-yellow-400', label: '就绪' },
    running: { bg: 'bg-green-500/20', text: 'text-green-400', label: '运行' },
    waiting: { bg: 'bg-purple-500/20', text: 'text-purple-400', label: '等待' },
    terminated: { bg: 'bg-gray-500/20', text: 'text-gray-400', label: '终止' }
  };

  // 活跃进程 (非终止)
  const activeProcesses = useMemo(() => {
    return status.processes.filter(p => p.state !== 'terminated');
  }, [status.processes]);

  // 运行中的进程
  const runningProcess = useMemo(() => {
    return status.processes.find(p => p.pid === status.runningProcess);
  }, [status.processes, status.runningProcess]);

  return (
    <div className="panel h-full flex flex-col overflow-hidden">
      {/* 标题栏 */}
      <div className="panel-header flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-lg">⚙️</span>
          <span className="text-terminal-text text-sm font-medium">
            Scheduler
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`
            px-2 py-0.5 rounded-full text-[10px] font-medium
            ${status.isRunning 
              ? 'bg-green-500/20 text-green-400' 
              : 'bg-gray-500/20 text-gray-400'}
          `}>
            {status.isRunning ? '● 运行中' : '○ 已停止'}
          </span>
        </div>
      </div>

      <div className="flex-1 p-3 overflow-auto">
        {/* 当前运行进程 */}
        <div className="mb-3">
          <div className="text-[10px] text-terminal-text/50 mb-1 uppercase tracking-wider">
            Current Process
          </div>
          {runningProcess ? (
            <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-green-400 font-bold">PID {runningProcess.pid}</span>
                  <span className="text-terminal-text">{runningProcess.name}</span>
                </div>
                <div className="text-[10px] text-green-400">
                  ⏱ {runningProcess.timeSliceRemaining}ms
                </div>
              </div>
              <div className="mt-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-green-500 transition-all duration-100"
                  style={{ width: `${(runningProcess.timeSliceRemaining / 100) * 100}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-3 text-center text-gray-500 text-sm">
              无运行进程
            </div>
          )}
        </div>

        {/* 就绪队列 */}
        <div className="mb-3">
          <div className="text-[10px] text-terminal-text/50 mb-1 uppercase tracking-wider">
            Ready Queue
          </div>
          {status.readyQueue.length > 0 ? (
            <div className="flex gap-1 flex-wrap">
              {status.readyQueue.map((pid, index) => {
                const proc = status.processes.find(p => p.pid === pid);
                return (
                  <div
                    key={pid}
                    className="bg-yellow-500/10 border border-yellow-500/30 rounded px-2 py-1 text-xs"
                    title={proc?.name || `PID ${pid}`}
                  >
                    <span className="text-yellow-400 font-medium">P{pid}</span>
                    {index === 0 && (
                      <span className="ml-1 text-yellow-500/50">→</span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-gray-500 text-xs">队列为空</div>
          )}
        </div>

        {/* 进程列表 */}
        <div>
          <div className="text-[10px] text-terminal-text/50 mb-1 uppercase tracking-wider">
            All Processes ({activeProcesses.length})
          </div>
          
          {activeProcesses.length > 0 ? (
            <div className="space-y-1">
              {activeProcesses.map(proc => {
                const stateStyle = stateColors[proc.state] || stateColors.new;
                return (
                  <div
                    key={proc.pid}
                    className={`
                      ${stateStyle.bg} border border-current/20 rounded-lg p-2
                      flex items-center justify-between text-xs
                    `}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${stateStyle.text}`}>
                        P{proc.pid}
                      </span>
                      <span className="text-terminal-text truncate max-w-[80px]">
                        {proc.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] ${stateStyle.text}`}>
                        {stateStyle.label}
                      </span>
                      <span className="text-terminal-text/40 text-[10px]">
                        {proc.cpuTime}ms
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-gray-500 text-xs text-center py-4">
              暂无进程
              <div className="text-[10px] mt-1 text-gray-600">
                使用 spawn &lt;name&gt; 创建
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 底部状态 */}
      <div className="px-3 pb-3 flex justify-between text-[10px] text-terminal-text/40">
        <span>时间片: 100ms</span>
        <span>Round Robin</span>
      </div>
    </div>
  );
}

export default ProcessVisualization;

