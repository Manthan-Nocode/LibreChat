import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthContext } from '~/hooks';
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
  const { user, token } = useAuthContext();
  const { showToast } = useToastContext();
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const { department, onBudgetUpdate, onBudgetAlert } = options;
  
  // Debounce WebSocket updates to prevent excessive API calls
  const updateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastUpdateRef = useRef<number>(0);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastToastRef = useRef<string>('');

  const debouncedBudgetUpdate = useCallback((update: BudgetUpdate) => {
    const now = Date.now();
    
    // Prevent updates more frequent than once per 2 seconds
    if (now - lastUpdateRef.current < 2000) {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
      
      updateTimeoutRef.current = setTimeout(() => {
        onBudgetUpdate?.(update);
        lastUpdateRef.current = Date.now();
      }, 2000);
      return;
    }
    
    lastUpdateRef.current = now;
    onBudgetUpdate?.(update);
  }, [onBudgetUpdate]);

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
    // Only connect if we have user and token, and user is university user
    if (!user || !token) {
      console.log('[BudgetWebSocket] Missing user or token:', { hasUser: !!user, hasToken: !!token });
      return;
    }

    // Only connect for university users
    if (!user.role?.includes('UNIVERSITY') && !user.department) {
      console.log('[BudgetWebSocket] Not a university user, skipping WebSocket connection');
      return;
    }
    
    if (socketRef.current?.connected) {
      console.log('[BudgetWebSocket] Socket already connected, skipping reconnection');
      return;
    }

    console.log('[BudgetWebSocket] Initializing connection for user:', user.id, 'department:', department);

    try {
      // Create socket connection - use consistent URL generation
      const getWebSocketUrl = () => {
        const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
        const host = window.location.hostname;
        const port = window.location.port || (protocol === 'https:' ? '443' : '80');

        // In development, frontend runs on 3090, API on 3080
        if (process.env.NODE_ENV === 'development' && port === '3090') {
          return `${protocol}//${host}:3080`;
        }

        // For production or other environments, use current host
        return `${protocol}//${host}:${port}`;
      };

      const websocketUrl = getWebSocketUrl();
      console.log('[BudgetWebSocket] Connecting to:', websocketUrl);
      
      const socket = io(websocketUrl, {
        auth: {
          token: token
        },
        autoConnect: true,
        reconnection: false, // Disable automatic reconnection to prevent errors
        timeout: 5000, // Reduced timeout
        forceNew: true,
        transports: ['websocket', 'polling']
      });

    socketRef.current = socket;

    // Connection event handlers
    socket.on('connect', () => {
      console.log('[BudgetWebSocket] Connected to budget monitoring');
      setIsConnected(true);
      
      // Subscribe to budget updates
      socket.emit('subscribe:budget', {
        department: department,
        userId: user.id,
        userRole: user.role
      });
    });

    socket.on('disconnect', () => {
      console.log('[BudgetWebSocket] Disconnected from budget monitoring');
      setIsConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('[BudgetWebSocket] Connection error:', error);
      setIsConnected(false);
      
      // Don't show error toast immediately, wait for multiple failures
      if (socket.io.engine?.upgradeError || socket.io.engine?.priorWebsocketSuccess === false) {
        console.warn('[BudgetWebSocket] WebSocket connection failed, trying fallback transports');
      } else {
        debouncedToast('Real-time updates temporarily unavailable', 'warning', 3000);
      }
    });

    socket.on('error', (error) => {
      console.error('[BudgetWebSocket] Socket error:', error);
      debouncedToast('Real-time update error occurred', 'error', 3000);
    });

    // Subscription confirmation
    socket.on('subscription:confirmed', (data) => {
      console.log('[BudgetWebSocket] Subscription confirmed:', data);
      // Only show toast on initial connection, not reconnections
      debouncedToast('Real-time budget monitoring active', 'success', 2000);
    });

    socket.on('subscription:error', (error) => {
      console.error('[BudgetWebSocket] Subscription error:', error);
      debouncedToast('Failed to connect to real-time updates', 'error', 3000);
    });

    // Budget update handlers with debouncing
    socket.on('budget:update', (update: BudgetUpdate) => {
      console.log('[BudgetWebSocket] Budget update received:', update);
      debouncedBudgetUpdate(update);

      // Show toast notification (debounced to prevent spam)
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
      
      if (onBudgetAlert) {
        onBudgetAlert(alert);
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
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
      
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
      
      if (socketRef.current) {
        try {
          socketRef.current.emit('unsubscribe:budget', { department });
          socketRef.current.disconnect();
        } catch (error) {
          console.warn('[BudgetWebSocket] Error during cleanup:', error);
        }
        socketRef.current = null;
      }
    };
  }, [user?.id, token, department, debouncedBudgetUpdate, onBudgetAlert, showToast]);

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
