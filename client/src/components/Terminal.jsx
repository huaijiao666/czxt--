/**
 * Terminal 组件 - 终端命令行界面
 * 增强版：命令补全、语法高亮、更好的样式
 */

import React, { useState, useRef, useEffect, useMemo } from 'react';

// 可用命令列表 (用于自动补全)
const COMMANDS = [
  { cmd: 'help', desc: '显示帮助信息' },
  { cmd: 'clear', desc: '清空终端' },
  { cmd: 'ls', desc: '列出所有文件' },
  { cmd: 'touch', desc: '创建空文件', usage: 'touch <文件名>' },
  { cmd: 'rm', desc: '删除文件', usage: 'rm <文件名>' },
  { cmd: 'write', desc: '写入文件', usage: 'write <文件名> "内容"' },
  { cmd: 'read', desc: '读取文件', usage: 'read <文件名>' },
  { cmd: 'cat', desc: '显示文件内容', usage: 'cat <文件名>' },
  { cmd: 'stat', desc: '显示文件信息', usage: 'stat <文件名>' },
  { cmd: 'format', desc: '格式化磁盘' },
  { cmd: 'status', desc: '显示磁盘状态' },
  { cmd: 'memory', desc: '显示内存缓冲区' },
  { cmd: 'flush', desc: '刷新脏页到磁盘' },
  { cmd: 'load', desc: '加载块到缓冲区', usage: 'load <块号>' },
  { cmd: 'ps', desc: '显示进程列表' },
  { cmd: 'spawn', desc: '创建新进程', usage: 'spawn <名称>' },
  { cmd: 'kill', desc: '终止进程', usage: 'kill <PID>' },
  { cmd: 'sched', desc: '调度器控制', usage: 'sched start|stop' },
];

export function Terminal({ onCommand, isConnected }) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState([
    { type: 'ascii', text: `
 ██████╗ ███████╗    ███████╗██╗███╗   ███╗
██╔═══██╗██╔════╝    ██╔════╝██║████╗ ████║
██║   ██║███████╗    ███████╗██║██╔████╔██║
██║   ██║╚════██║    ╚════██║██║██║╚██╔╝██║
╚██████╔╝███████║    ███████║██║██║ ╚═╝ ██║
 ╚═════╝ ╚══════╝    ╚══════╝╚═╝╚═╝     ╚═╝` },
    { type: 'system', text: '🖥️  操作系统模拟器 v1.0' },
    { type: 'system', text: "输入 'help' 查看可用命令，Tab 键自动补全" },
    { type: 'divider' }
  ]);
  const [commandHistory, setCommandHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState(0);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const inputRef = useRef(null);
  const terminalRef = useRef(null);

  // 自动滚动到底部
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [history]);

  // 聚焦输入框
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 生成命令补全建议
  const updateSuggestions = (value) => {
    if (!value.trim()) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const parts = value.trim().split(/\s+/);
    const cmd = parts[0].toLowerCase();

    // 只补全命令部分
    if (parts.length === 1) {
      const matches = COMMANDS.filter(c => 
        c.cmd.startsWith(cmd) && c.cmd !== cmd
      );
      setSuggestions(matches);
      setShowSuggestions(matches.length > 0);
      setSelectedSuggestion(0);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  // 处理输入变化
  const handleInputChange = (e) => {
    const value = e.target.value;
    setInput(value);
    updateSuggestions(value);
  };

  // 应用补全建议
  const applySuggestion = (suggestion) => {
    setInput(suggestion.cmd + ' ');
    setSuggestions([]);
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  // 处理命令提交
  const handleSubmit = async (e) => {
    e.preventDefault();
    setShowSuggestions(false);
    
    const cmd = input.trim();
    if (!cmd) return;

    // 添加命令到历史
    setHistory(prev => [...prev, { type: 'input', text: cmd }]);
    setCommandHistory(prev => [cmd, ...prev.filter(c => c !== cmd)].slice(0, 50));
    setHistoryIndex(-1);
    setInput('');
    setIsProcessing(true);

    // 处理 clear 命令
    if (cmd.toLowerCase() === 'clear') {
      setHistory([
        { type: 'system', text: '🖥️ OS Simulator v1.0' },
        { type: 'divider' }
      ]);
      setIsProcessing(false);
      return;
    }

    try {
      // 发送命令到服务器
      const result = await onCommand(cmd);
      
      if (result.isClear) {
        setHistory([
          { type: 'system', text: '🖥️ OS Simulator v1.0' },
          { type: 'divider' }
        ]);
      } else if (result.output) {
        setHistory(prev => [...prev, {
          type: result.success ? 'output' : 'error',
          text: result.output
        }]);
      }
    } catch (error) {
      setHistory(prev => [...prev, {
        type: 'error',
        text: `错误: ${error.message}`
      }]);
    }

    setIsProcessing(false);
  };

  // 处理键盘事件
  const handleKeyDown = (e) => {
    // Tab 补全
    if (e.key === 'Tab') {
      e.preventDefault();
      if (suggestions.length > 0) {
        applySuggestion(suggestions[selectedSuggestion]);
      }
      return;
    }

    // 上下键选择补全建议
    if (showSuggestions) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestion(prev => 
          prev < suggestions.length - 1 ? prev + 1 : 0
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestion(prev => 
          prev > 0 ? prev - 1 : suggestions.length - 1
        );
        return;
      }
      if (e.key === 'Escape') {
        setShowSuggestions(false);
        return;
      }
    }

    // 历史导航 (无补全建议时)
    if (!showSuggestions) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (historyIndex < commandHistory.length - 1) {
          const newIndex = historyIndex + 1;
          setHistoryIndex(newIndex);
          setInput(commandHistory[newIndex]);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (historyIndex > 0) {
          const newIndex = historyIndex - 1;
          setHistoryIndex(newIndex);
          setInput(commandHistory[newIndex]);
        } else if (historyIndex === 0) {
          setHistoryIndex(-1);
          setInput('');
        }
      }
    }
  };

  // 点击终端区域时聚焦输入框
  const handleTerminalClick = () => {
    inputRef.current?.focus();
  };

  // 语法高亮渲染
  const renderLine = (line, index) => {
    switch (line.type) {
      case 'ascii':
        return (
          <pre key={index} className="text-terminal-cyan text-[10px] leading-tight opacity-80 font-mono">
            {line.text}
          </pre>
        );
      case 'divider':
        return <div key={index} className="border-b border-terminal-text/20 my-2"></div>;
      case 'input':
        return (
          <div key={index} className="flex gap-2 output-line">
            <span className="text-terminal-green">❯</span>
            <span className="text-terminal-text">{highlightCommand(line.text)}</span>
          </div>
        );
      case 'error':
        return (
          <pre key={index} className="text-terminal-red whitespace-pre-wrap pl-4 output-line">
            {line.text}
          </pre>
        );
      case 'system':
        return (
          <div key={index} className="text-terminal-purple output-line">
            {line.text}
          </div>
        );
      default:
        return (
          <pre key={index} className="text-terminal-text whitespace-pre-wrap pl-4 output-line opacity-90">
            {line.text}
          </pre>
        );
    }
  };

  // 命令语法高亮
  const highlightCommand = (text) => {
    const parts = text.split(/(\s+)/);
    if (parts.length === 0) return text;

    const cmd = parts[0];
    const isValidCmd = COMMANDS.some(c => c.cmd === cmd.toLowerCase());

    return (
      <>
        <span className={isValidCmd ? 'text-terminal-blue font-semibold' : 'text-terminal-red'}>
          {cmd}
        </span>
        {parts.slice(1).map((part, i) => {
          // 高亮引号内容
          if (part.startsWith('"') || part.startsWith("'")) {
            return <span key={i} className="text-terminal-yellow">{part}</span>;
          }
          // 高亮数字
          if (/^\d+$/.test(part)) {
            return <span key={i} className="text-terminal-orange">{part}</span>;
          }
          return <span key={i}>{part}</span>;
        })}
      </>
    );
  };

  return (
    <div className="panel h-full flex flex-col overflow-hidden">
      {/* 标题栏 */}
      <div className="panel-header flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex gap-2">
            <span className="w-3 h-3 rounded-full bg-terminal-red hover:brightness-110 transition-all cursor-pointer"></span>
            <span className="w-3 h-3 rounded-full bg-terminal-yellow hover:brightness-110 transition-all cursor-pointer"></span>
            <span className="w-3 h-3 rounded-full bg-terminal-green hover:brightness-110 transition-all cursor-pointer"></span>
          </div>
          <span className="text-terminal-text text-sm font-medium">
            💻 Terminal
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`status-dot ${isConnected ? 'online' : 'offline'}`}></span>
          <span className="text-xs text-terminal-text opacity-60">
            {isConnected ? '已连接' : '未连接'}
          </span>
        </div>
      </div>

      {/* 终端内容区 */}
      <div 
        ref={terminalRef}
        className="flex-1 overflow-y-auto p-4 font-mono text-sm cursor-text min-h-0"
        onClick={handleTerminalClick}
      >
        {history.map((line, index) => renderLine(line, index))}

        {/* 输入行 */}
        <div className="relative mt-2">
          <form onSubmit={handleSubmit} className="flex gap-2 items-center">
            <span className="text-terminal-green">❯</span>
            <div className="flex-1 relative">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                disabled={isProcessing || !isConnected}
                className="terminal-input w-full bg-transparent"
                placeholder={isConnected ? "输入命令... (Tab 补全)" : "等待连接..."}
                autoComplete="off"
                spellCheck="false"
              />
            </div>
            {!isProcessing && <span className="text-terminal-green animate-cursor-blink">▋</span>}
            {isProcessing && (
              <span className="text-terminal-yellow animate-spin">⟳</span>
            )}
          </form>

          {/* 命令补全建议 */}
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-6 bottom-full mb-1 bg-terminal-bg border border-terminal-text/20 rounded-lg shadow-xl overflow-hidden z-10 min-w-[200px]">
              {suggestions.map((s, i) => (
                <div
                  key={s.cmd}
                  className={`px-3 py-2 cursor-pointer flex justify-between items-center gap-4 ${
                    i === selectedSuggestion 
                      ? 'bg-terminal-blue/20 text-terminal-blue' 
                      : 'text-terminal-text hover:bg-terminal-text/5'
                  }`}
                  onClick={() => applySuggestion(s)}
                >
                  <span className="font-medium">{s.cmd}</span>
                  <span className="text-xs opacity-50">{s.desc}</span>
                </div>
              ))}
              <div className="px-3 py-1 text-xs text-terminal-text/40 border-t border-terminal-text/10">
                Tab 或 ↑↓ 选择
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Terminal;
