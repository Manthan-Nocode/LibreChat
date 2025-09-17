import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useUniversityAuth } from '~/hooks';
import { useToastContext } from '@librechat/client';

interface BudgetUpdate {
  type: string;
  department: string;
  budget?: any;
  limits?: any;
  updatedBy: string;
  timestamp: string;
}

interface BudgetAlert {
  type: string;
  department: string;
  percentage: number;
  threshold: number;
  timestamp: string;
}

interface UseBudgetWebSocketOptions {
  department?: string;
  onBudgetUpdate?: (update: BudgetUpdate) => void;
  onBudgetAlert?: (alert: BudgetAlert) => void;
}

export const useBudgetWebSocket = (options: UseBudgetWebSocketOptions = {}) => {
  const { user, token } = useUniversityAuth();
  const { showToast } = useToastContext();
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const { department, onBudgetUpdate, onBudgetAlert } = options;
  
  // Refs for callbacks to prevent re-renders
  const callbacksRef = useRef({
    onBudgetUpdate,
    onBudgetAlert
  });
  
  // Update refs when callbacks change
  useEffect(() => {
    callbacksRef.current = {
      onBudgetUpdate,
      onBudgetAlert
    };
  }, [onBudgetUpdate, onBudgetAlert]);
  
  // Track connection state to prevent disconnect loops
  const isConnectingRef = useRef(false);
  
  // Simple debounce for toasts
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastToastRef = useRef<string>('');

  const debouncedToast = useCallback((message: string, status: 'success' | 'error' | 'info' | 'warning', duration: number = 2000) => {
    // Prevent duplicate toasts within 5 seconds
    if (lastToastRef.current === message) {
      return;
    }
    
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    
    lastToastRef.current = message;
    showToast({ message, status, duration });
    
    toastTimeoutRef.current = setTimeout(() => {
      lastToastRef.current = '';
    }, 5000);
  }, [showToast]);

  useEffect(() => {
    // Only connect if we have user and token
    if (!user || !token) {
      console.log('[BudgetWebSocket] Missing user or token');
      return;
    }

    // Check if user has appropriate role
    const validUniversityRoles = [
      'SUPER_ADMIN',
      'UNIVERSITY_ADMIN',
      'DEPARTMENT_ADMIN',
      'DEPARTMENT_MANAGER',
      'FACULTY'
    ];
    
    if (!validUniversityRoles.includes(user.role) && !user.department) {
      console.log('[BudgetWebSocket] Not a university user, skipping WebSocket connection');
      return;
    }

    // Only reconnect if necessary parameters changed
    if (socketRef.current && 
        socketRef.current.auth?.token === token && 
        isConnectingRef.current) {
      console.log('[BudgetWebSocket] Socket already connecting with same token, skipping recreation');
      return;
    }
    
    // Clean up existing socket
    if (socketRef.current) {
      console.log('[BudgetWebSocket] Disconnecting existing socket');
      isConnectingRef.current = true;
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    // Determine WebSocket URL - use consistent URL generation
    const getWebSocketUrl = () => {
      if (process.env.NODE_ENV === 'development') {
        // In development, frontend runs on 3090, API on 3800
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const hostname = window.location.hostname;
        return `${protocol}//${hostname}:3800`;
      } else {
        // In production, use same host as current page
        return `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
      }
    };

    const websocketUrl = getWebSocketUrl();
    
    console.log('[BudgetWebSocket] Connecting to:', websocketUrl);

    try {
      // Create socket connection
      const socket = io(websocketUrl, {
        auth: {
          token: token
        },
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 10000,
        forceNew: true,
        transports: ['websocket', 'polling']
      });

      socketRef.current = socket;

      // Connection event handlers
      socket.on('connect', () => {
        console.log('[BudgetWebSocket] Connected to budget monitoring');
        setIsConnected(true);
        setConnectionError(null);
        isConnectingRef.current = false;
        
        // Subscribe to budget updates
        socket.emit('subscribe:budget', {
          department: department,
          userId: user.id,
          userRole: user.role
        });
      });

      socket.on('disconnect', (reason) => {
        console.log('[BudgetWebSocket] Disconnected from budget monitoring:', reason);
        setIsConnected(false);
      });

      socket.on('connect_error', (error) => {
        console.error('[BudgetWebSocket] Connection error:', error);
        setIsConnected(false);
        
        // Handle specific errors
        if (error.message === 'Authentication error: Not a university user' || 
            error.message?.includes('Not a university user')) {
          console.error('[BudgetWebSocket] Authentication failed:', user.role);
          setConnectionError('Authentication failed');
          debouncedToast('You do not have permission to access budget monitoring', 'error', 5000);
        } else if (error.message?.includes('jwt expired') || error.message?.includes('Authentication failed')) {
          console.warn('[BudgetWebSocket] Token expired, attempting refresh...');
          // Token expired - stop reconnection attempts for now, but don't show toast
          // The auth context will handle token refresh automatically
          setConnectionError('Token refresh needed');
          // Don't show session expired toast - the auth system handles this automatically
          console.log('[BudgetWebSocket] Token refresh needed, auth system will handle this');
          socket.disconnect();
        } else {
          // For other errors, just log but don't show toast to avoid spam
          console.warn('[BudgetWebSocket] Connection failed, will retry automatically');
        }
      });

      socket.on('error', (error) => {
        console.error('[BudgetWebSocket] Socket error:', error);
        // Don't show toast for every socket error
      });

      // Subscription confirmation
      socket.on('subscription:confirmed', (data) => {
        console.log('[BudgetWebSocket] Subscription confirmed:', data);
        debouncedToast('Real-time budget monitoring active', 'success', 2000);
      });

      socket.on('subscription:error', (error) => {
        console.error('[BudgetWebSocket] Subscription error:', error);
        debouncedToast('Failed to connect to real-time updates', 'error', 3000);
      });

      // Budget update handlers
      socket.on('budget:update', (update: BudgetUpdate) => {
        console.log('[BudgetWebSocket] Budget update received:', update);
        callbacksRef.current.onBudgetUpdate?.(update);

        // Show toast notification
        switch (update.type) {
          case 'budget_updated':
            debouncedToast(`Budget updated: ${update.department}`, 'info', 2000);
            break;
          case 'limits_updated':
            debouncedToast(`Limits updated: ${update.department}`, 'info', 2000);
            break;
        }
      });

      socket.on('budget:alert', (alert: BudgetAlert) => {
        console.log('[BudgetWebSocket] Budget alert received:', alert);
        
        if (callbacksRef.current.onBudgetAlert) {
          callbacksRef.current.onBudgetAlert(alert);
        }

        // Show alert toast
        const alertMessage = `${alert.department}: ${alert.percentage}% used (${alert.type})`;
        debouncedToast(alertMessage, alert.type === 'critical' || alert.type === 'emergency' ? 'error' : 'warning', 5000);
      });

    } catch (error) {
      console.error('[BudgetWebSocket] Failed to initialize WebSocket connection:', error);
      setConnectionError('WebSocket connection failed');
      setIsConnected(false);
    }

    return () => {
      if (socketRef.current) {
        console.log('[BudgetWebSocket] Cleaning up socket connection');
        isConnectingRef.current = false;
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
    };
  }, [user?.id, token, department, debouncedToast]);

  const emit = useCallback((event: string, data: any) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit(event, data);
    }
  }, [isConnected]);

  return {
    socket: socketRef.current,
    isConnected,
    connectionError,
    emit
  };
};

export default useBudgetWebSocket;