/**
 * DiskVisualization 组件 - 磁盘可视化 (32x32 网格)
 * 增强版：动画效果、详细提示、区域标注
 */

import React, { useMemo, useState } from 'react';

export function DiskVisualization({ blocks = [] }) {
  const [hoveredBlock, setHoveredBlock] = useState(null);
  const [selectedBlock, setSelectedBlock] = useState(null);

  // 计算统计信息
  const stats = useMemo(() => {
    const total = blocks.length || 1024;
    const used = blocks.filter(b => b?.used).length;
    const free = total - used;
    const superblock = blocks.filter(b => b?.type === 'superblock').length;
    const bitmap = blocks.filter(b => b?.type === 'bitmap').length;
    const inode = blocks.filter(b => b?.type === 'inode').length;
    const data = blocks.filter(b => b?.type === 'data').length;

    return { total, used, free, superblock, bitmap, inode, data };
  }, [blocks]);

  // 获取块的颜色
  const getBlockColor = (block) => {
    if (!block) return 'bg-gray-800';
    
    switch (block.type) {
      case 'superblock':
        return 'bg-rose-500';
      case 'bitmap':
        return 'bg-amber-500';
      case 'inode':
        return 'bg-orange-400';
      case 'data':
        return 'bg-sky-500';
      default:
        return 'bg-gray-700';
    }
  };

  // 获取块的悬停样式
  const getBlockHoverStyle = (block, index) => {
    const isHovered = hoveredBlock === index;
    const isSelected = selectedBlock === index;
    
    if (isSelected) {
      return 'ring-2 ring-white ring-offset-1 ring-offset-terminal-bg scale-150 z-20';
    }
    if (isHovered) {
      return 'scale-125 z-10 brightness-125';
    }
    return '';
  };

  // 获取块的详细信息
  const getBlockInfo = (block, index) => {
    if (!block) return { title: `Block ${index}`, details: '未知状态' };
    
    const typeNames = {
      superblock: 'Superblock',
      bitmap: '位示图 (Bitmap)',
      inode: 'Inode 区',
      data: '数据块',
      free: '空闲块'
    };

    const title = `Block ${index}`;
    let details = typeNames[block.type] || block.type;
    
    if (block.type === 'superblock') {
      details += '\n文件系统元信息';
    } else if (block.type === 'bitmap') {
      details += '\n块使用状态位图';
    } else if (block.type === 'inode') {
      const inodeIndex = index - 3;
      details += `\nInode #${inodeIndex}`;
    } else if (block.type === 'data') {
      details += '\n存储文件内容';
    }

    return { title, details, used: block.used };
  };

  // 区域分割线位置
  const regionBoundaries = {
    superblock: { start: 0, end: 0 },
    bitmap: { start: 1, end: 2 },
    inode: { start: 3, end: 66 },
    data: { start: 67, end: 1023 }
  };

  return (
    <div className="panel h-full flex flex-col overflow-hidden">
      {/* 标题栏 */}
      <div className="panel-header flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-lg">💾</span>
          <span className="text-terminal-text text-sm font-medium">
            Virtual Disk
          </span>
        </div>
        <span className="text-xs text-terminal-text opacity-60">
          64KB • 1024 Blocks
        </span>
      </div>

      {/* 磁盘网格 */}
      <div className="flex-1 p-3 overflow-hidden flex flex-col min-h-0">
        <div 
          className="grid gap-[1px] flex-1 min-h-0"
          style={{
            gridTemplateColumns: 'repeat(32, 1fr)',
            gridTemplateRows: 'repeat(32, 1fr)'
          }}
        >
          {Array.from({ length: 1024 }, (_, index) => {
            const block = blocks[index];
            const info = getBlockInfo(block, index);
            
            return (
              <div
                key={index}
                className={`
                  rounded-[2px] cursor-pointer transition-all duration-150
                  ${getBlockColor(block)}
                  ${block?.used ? 'opacity-100' : 'opacity-30'}
                  ${getBlockHoverStyle(block, index)}
                `}
                onMouseEnter={() => setHoveredBlock(index)}
                onMouseLeave={() => setHoveredBlock(null)}
                onClick={() => setSelectedBlock(selectedBlock === index ? null : index)}
                title={`${info.title}\n${info.details}`}
              />
            );
          })}
        </div>

        {/* 悬停/选中信息面板 */}
        {(hoveredBlock !== null || selectedBlock !== null) && (
          <div className="mt-2 p-2 bg-terminal-bg/80 rounded-lg border border-terminal-text/10 text-xs">
            {(() => {
              const idx = selectedBlock ?? hoveredBlock;
              const block = blocks[idx];
              const info = getBlockInfo(block, idx);
              return (
                <div className="flex items-center gap-3">
                  <div className={`w-4 h-4 rounded ${getBlockColor(block)}`}></div>
                  <div>
                    <div className="font-medium text-terminal-text">{info.title}</div>
                    <div className="text-terminal-text/60">{info.details.split('\n')[0]}</div>
                  </div>
                  <div className="ml-auto text-terminal-text/40">
                    {info.used ? '已使用' : '空闲'}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* 图例 */}
        <div className="mt-2 pt-2 border-t border-terminal-text/10 flex flex-wrap gap-3 text-[10px]">
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 rounded-sm bg-rose-500"></div>
            <span className="text-terminal-text/70">Super</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 rounded-sm bg-amber-500"></div>
            <span className="text-terminal-text/70">Bitmap</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 rounded-sm bg-orange-400"></div>
            <span className="text-terminal-text/70">Inode</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 rounded-sm bg-sky-500"></div>
            <span className="text-terminal-text/70">Data</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 rounded-sm bg-gray-700 opacity-40"></div>
            <span className="text-terminal-text/70">Free</span>
          </div>
        </div>

        {/* 统计信息 */}
        <div className="mt-2 grid grid-cols-4 gap-1 text-[10px]">
          <div className="bg-terminal-text/5 rounded px-2 py-1 text-center">
            <div className="text-terminal-text/50">系统</div>
            <div className="text-orange-400 font-medium">{stats.superblock + stats.bitmap + stats.inode}</div>
          </div>
          <div className="bg-terminal-text/5 rounded px-2 py-1 text-center">
            <div className="text-terminal-text/50">数据</div>
            <div className="text-sky-400 font-medium">{stats.data}</div>
          </div>
          <div className="bg-terminal-text/5 rounded px-2 py-1 text-center">
            <div className="text-terminal-text/50">已用</div>
            <div className="text-rose-400 font-medium">{stats.used}</div>
          </div>
          <div className="bg-terminal-text/5 rounded px-2 py-1 text-center">
            <div className="text-terminal-text/50">空闲</div>
            <div className="text-terminal-green font-medium">{stats.free}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DiskVisualization;
