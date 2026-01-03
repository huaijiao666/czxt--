/**
 * MemoryVisualization 组件 - 内存缓冲区可视化
 * 增强版：实时更新、LRU 排序、详细状态
 */

import React, { useMemo } from 'react';

export function MemoryVisualization({ pages = [] }) {
  // 默认 8 个内存页
  const memoryPages = useMemo(() => {
    return Array.from({ length: 8 }, (_, index) => {
      const page = pages[index];
      return page || {
        id: index,
        status: 'empty',
        blockIndex: null,
        processId: null,
        dirty: false,
        locked: false
      };
    });
  }, [pages]);

  // 计算统计
  const stats = useMemo(() => {
    const used = memoryPages.filter(p => p.status !== 'empty' && p.blockIndex !== null && p.blockIndex >= 0).length;
    const dirty = memoryPages.filter(p => p.dirty).length;
    const locked = memoryPages.filter(p => p.locked).length;
    return { used, dirty, locked, free: 8 - used };
  }, [memoryPages]);

  const getPageStyle = (page) => {
    if (page.status === 'empty' || page.blockIndex === null || page.blockIndex < 0) {
      return {
        bg: 'bg-gray-800/50',
        border: 'border-gray-600/30',
        text: 'text-gray-500'
      };
    }
    if (page.dirty) {
      return {
        bg: 'bg-amber-500/10',
        border: 'border-amber-500',
        text: 'text-amber-400'
      };
    }
    return {
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500',
      text: 'text-emerald-400'
    };
  };

  const getStatusLabel = (page) => {
    if (page.status === 'empty' || page.blockIndex === null || page.blockIndex < 0) {
      return { label: 'EMPTY', color: 'text-gray-500' };
    }
    if (page.dirty) {
      return { label: 'DIRTY', color: 'text-amber-400' };
    }
    return { label: 'CLEAN', color: 'text-emerald-400' };
  };

  return (
    <div className="panel h-full flex flex-col overflow-hidden">
      {/* 标题栏 */}
      <div className="panel-header flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-lg">🧠</span>
          <span className="text-terminal-text text-sm font-medium">
            Buffer Pool
          </span>
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <span className="text-terminal-text/50">LRU</span>
          <span className="px-1.5 py-0.5 rounded bg-terminal-text/10 text-terminal-text/70">
            8 Pages
          </span>
        </div>
      </div>

      {/* 内存页网格 */}
      <div className="flex-1 p-3 overflow-hidden">
        <div className="grid grid-cols-4 gap-2 h-full">
          {memoryPages.map((page, index) => {
            const style = getPageStyle(page);
            const status = getStatusLabel(page);
            const hasContent = page.blockIndex !== null && page.blockIndex >= 0;
            
            return (
              <div
                key={index}
                className={`
                  rounded-lg p-2 flex flex-col
                  border-2 transition-all duration-200
                  ${style.bg} ${style.border}
                  ${page.locked ? 'animate-pulse' : ''}
                  hover:brightness-110
                `}
              >
                {/* 页头 */}
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] text-terminal-text/40 font-medium">
                    P{index}
                  </span>
                  {page.locked && (
                    <span className="text-[10px] text-rose-400">🔒</span>
                  )}
                </div>

                {/* 块信息 */}
                <div className="flex-1 flex flex-col items-center justify-center">
                  {hasContent ? (
                    <>
                      <div className="text-lg font-bold text-sky-400">
                        B{page.blockIndex}
                      </div>
                      {page.processId !== null && page.processId >= 0 && (
                        <div className="text-[10px] text-purple-400 mt-0.5">
                          P{page.processId}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-lg text-gray-600">—</div>
                  )}
                </div>

                {/* 状态标签 */}
                <div className={`text-[9px] font-medium text-center ${status.color}`}>
                  {status.label}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 底部状态栏 */}
      <div className="px-3 pb-3">
        {/* 统计条 */}
        <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden flex mb-2">
          <div 
            className="bg-emerald-500 transition-all duration-300"
            style={{ width: `${((stats.used - stats.dirty) / 8) * 100}%` }}
          />
          <div 
            className="bg-amber-500 transition-all duration-300"
            style={{ width: `${(stats.dirty / 8) * 100}%` }}
          />
        </div>

        {/* 图例 */}
        <div className="flex justify-between text-[10px]">
          <div className="flex gap-3">
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-sm bg-emerald-500"></div>
              <span className="text-terminal-text/60">Clean {stats.used - stats.dirty}</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-sm bg-amber-500"></div>
              <span className="text-terminal-text/60">Dirty {stats.dirty}</span>
            </div>
          </div>
          <div className="text-terminal-text/40">
            Free: {stats.free}
          </div>
        </div>
      </div>
    </div>
  );
}

export default MemoryVisualization;
