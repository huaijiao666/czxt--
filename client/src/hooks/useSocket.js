/**
 * useSocket Hook - Socket.io 连接管理
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = 'http://localhost:3001';

export function useSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const [diskBlocks, setDiskBlocks] = useState([]);
  const [memoryPages, setMemoryPages] = useState([]);
  const [schedulerStatus, setSchedulerStatus] = useState(null);
  const socketRef = useRef(null);

  useEffect(() => {
    // 创建 Socket 连接
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    // 连接事件
    socket.on('connect', () => {
      console.log('🔌 已连接到服务器');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('🔌 与服务器断开连接');
      setIsConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('连接错误:', error.message);
      setIsConnected(false);
    });

    // 磁盘状态更新
    socket.on('disk:status', (blocks) => {
      setDiskBlocks(blocks);
    });

    socket.on('disk:updated', (blocks) => {
      setDiskBlocks(blocks);
    });

    // 内存状态更新
    socket.on('memory:status', (pages) => {
      setMemoryPages(pages);
    });

    socket.on('memory:updated', (pages) => {
      setMemoryPages(pages);
    });

    // 调度器状态更新
    socket.on('scheduler:status', (status) => {
      setSchedulerStatus(status);
    });

    // 清理
    return () => {
      socket.disconnect();
    };
  }, []);

  // 发送命令
  const sendCommand = useCallback((cmd) => {
    return new Promise((resolve) => {
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('command', { cmd });
        
        // 监听一次性响应
        socketRef.current.once('command:result', (result) => {
          resolve(result);
        });
      } else {
        resolve({
          success: false,
          output: '❌ 未连接到服务器'
        });
      }
    });
  }, []);

  // 请求磁盘状态
  const requestDiskStatus = useCallback(() => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('disk:request');
    }
  }, []);

  // 请求内存状态
  const requestMemoryStatus = useCallback(() => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('memory:request');
    }
  }, []);

  // 请求调度器状态
  const requestSchedulerStatus = useCallback(() => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('scheduler:request');
    }
  }, []);

  return {
    isConnected,
    diskBlocks,
    memoryPages,
    schedulerStatus,
    sendCommand,
    requestDiskStatus,
    requestMemoryStatus,
    requestSchedulerStatus,
    socket: socketRef.current
  };
}

export default useSocket;

