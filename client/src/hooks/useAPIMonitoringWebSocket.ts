import { useState, useEffect, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthContext } from '~/hooks';

interface RealTimeStats {
  totalRequests: number;
  errorCount: number;
  avgResponseTime: number;
  totalCost: number;
}

interface APIUsageUpdate {
  requestId: string;
  endpoint: string;
  method: string;
  statusCode: number;
  responseTime: number;
  success: boolean;
  estimatedCost: number;
  department?: string;
  userRole?: string;
  timestamp: string;
}

interface UseAPIMonitoringWebSocket {
  isConnected: boolean;
  realTimeStats: RealTimeStats | null;
  recentUsage: APIUsageUpdate[];
  connectionError: string | null;
  subscribe: (types: string[]) => void;
  unsubscribe: () => void;
}

export const useAPIMonitoringWebSocket = (): UseAPIMonitoringWebSocket => {
  const [isConnected, setIsConnected] = useState(false);
  const [realTimeStats, setRealTimeStats] = useState<RealTimeStats | null>(null);
  const [recentUsage, setRecentUsage] = useState<APIUsageUpdate[]>([]);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  
  const socketRef = useRef<Socket | null>(null);
  const { user } = useAuthContext();
  
  const connectSocket = useCallback(() => {
    if (socketRef.current?.connected) {
      return;
    }

    try {
      // Create socket connection
      const socket = io(window.location.origin, {
        transports: ['websocket', 'polling'],
        timeout: 20000,
      });

      socketRef.current = socket;

      // Connection handlers
      socket.on('connect', () => {
        console.log('[APIMonitoring] WebSocket connected');
        setIsConnected(true);
        setConnectionError(null);
        
        // Subscribe to API monitoring updates
        if (user) {
          socket.emit('subscribe:api-monitoring', {
            department: user.department,
            userId: user.id,
            userRole: user.role,
            monitoringTypes: ['real-time', 'analytics', 'errors']
          });
        }
      });

      socket.on('disconnect', () => {
        console.log('[APIMonitoring] WebSocket disconnected');
        setIsConnected(false);
      });

      socket.on('connect_error', (error) => {
        console.error('[APIMonitoring] WebSocket connection error:', error);
        setConnectionError(error.message);
        setIsConnected(false);
      });

      // API monitoring event handlers
      socket.on('api-monitoring:subscription-confirmed', (data) => {
        console.log('[APIMonitoring] Subscription confirmed:', data);
      });

      socket.on('api-monitoring:real-time-stats', (stats: RealTimeStats) => {
        console.log('[APIMonitoring] Real-time stats received:', stats);
        setRealTimeStats(stats);
      });

      socket.on('api-monitoring:usage-update', (usage: APIUsageUpdate) => {
        console.log('[APIMonitoring] Usage update received:', usage);
        setRecentUsage(prev => {
          const updated = [usage, ...prev.slice(0, 99)]; // Keep last 100 entries
          return updated;
        });
        
        // Update real-time stats incrementally if we have them
        setRealTimeStats(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            totalRequests: prev.totalRequests + 1,
            errorCount: prev.errorCount + (usage.success ? 0 : 1),
            totalCost: prev.totalCost + usage.estimatedCost,
            // Recalculate average response time (simplified)
            avgResponseTime: (prev.avgResponseTime * (prev.totalRequests - 1) + usage.responseTime) / prev.totalRequests
          };
        });
      });

      socket.on('api-monitoring:error-alert', (error) => {
        console.warn('[APIMonitoring] Error alert received:', error);
        // Could show toast notification here
      });

      socket.on('api-monitoring:analytics-update', (analytics) => {
        console.log('[APIMonitoring] Analytics update received:', analytics);
        // Could trigger query refetch here
      });

      socket.on('api-monitoring:error', (error) => {
        console.error('[APIMonitoring] Monitoring error:', error);
        setConnectionError(error.message);
      });

      // Request initial real-time stats
      socket.emit('api-monitoring:get-real-time-stats');

    } catch (error) {
      console.error('[APIMonitoring] Failed to create WebSocket connection:', error);
      setConnectionError(error instanceof Error ? error.message : 'Unknown connection error');
    }
  }, [user]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('unsubscribe:api-monitoring', {
        department: user?.department
      });
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setIsConnected(false);
  }, [user]);

  const subscribe = useCallback((types: string[]) => {
    if (socketRef.current && user) {
      socketRef.current.emit('subscribe:api-monitoring', {
        department: user.department,
        userId: user.id,
        userRole: user.role,
        monitoringTypes: types
      });
    }
  }, [user]);

  const unsubscribe = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('unsubscribe:api-monitoring', {
        department: user?.department
      });
    }
  }, [user]);

  // Auto-connect when user is available
  useEffect(() => {
    if (user) {
      connectSocket();
    }

    return () => {
      disconnect();
    };
  }, [user, connectSocket, disconnect]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isConnected,
    realTimeStats,
    recentUsage,
    connectionError,
    subscribe,
    unsubscribe,
  };
};