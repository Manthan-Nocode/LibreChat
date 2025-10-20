import { useEffect, useRef, useCallback, useState } from 'react';

interface WebSocketMessage {
  type: string;
  data: any;
  timestamp?: number;
}

interface WebSocketOptions {
  endpoint: string;
  onMessage: (data: WebSocketMessage) => void;
  onConnect?: () => void;
  onDisconnect?: (event?: CloseEvent) => void;
  onError?: (error: Event) => void;
  maxReconnectAttempts?: number;
  reconnectDelay?: number;
  connectionTimeout?: number;
}

export interface ConnectionStatus {
  status: 'connecting' | 'connected' | 'disconnected' | 'reconnecting';
  reconnectAttempts: number;
  lastError?: string;
  uptime?: number;
}

export const useExtensionLabsWebSocket = (options: WebSocketOptions) => {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const connectionStartTimeRef = useRef<number>();
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    status: 'disconnected',
    reconnectAttempts: 0
  });

  const {
    endpoint,
    onMessage,
    onConnect,
    onDisconnect,
    onError,
    maxReconnectAttempts = 5,
    reconnectDelay = 3000,
    connectionTimeout = 10000
  } = options;

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    setConnectionStatus(prev => ({
      ...prev,
      status: 'connecting',
      reconnectAttempts: reconnectAttemptsRef.current,
      lastError: undefined
    }));

    const token = localStorage.getItem('token');
    if (!token) {
      setConnectionStatus(prev => ({
        ...prev,
        status: 'disconnected',
        lastError: 'No authentication token found'
      }));
      return;
    }

    // Use WebSocket URL from environment or fallback
    const wsUrl = `${process.env.REACT_APP_WS_URL || 'ws://localhost:3080'}${endpoint}?token=${token}`;

    console.log(`Connecting to extension-labs WebSocket: ${wsUrl}`);

    try {
      wsRef.current = new WebSocket(wsUrl);

      // Set connection timeout
      const timeoutId = setTimeout(() => {
        if (wsRef.current?.readyState === WebSocket.CONNECTING) {
          wsRef.current.close();
          setConnectionStatus(prev => ({
            ...prev,
            status: 'disconnected',
            lastError: 'Connection timeout'
          }));
        }
      }, connectionTimeout);

      wsRef.current.onopen = () => {
        clearTimeout(timeoutId);
        reconnectAttemptsRef.current = 0;
        connectionStartTimeRef.current = Date.now();

        setConnectionStatus({
          status: 'connected',
          reconnectAttempts: 0,
          uptime: 0
        });

        console.log('extension-labs WebSocket connected successfully');
        onConnect?.();
      };

      wsRef.current.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);

          // Update uptime if connected
          if (connectionStatus.status === 'connected' && connectionStartTimeRef.current) {
            setConnectionStatus(prev => ({
              ...prev,
              uptime: Date.now() - connectionStartTimeRef.current!
            }));
          }

          onMessage(message);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      wsRef.current.onclose = (event) => {
        clearTimeout(timeoutId);

        const wasConnected = connectionStatus.status === 'connected';

        setConnectionStatus(prev => ({
          ...prev,
          status: 'disconnected',
          uptime: undefined
        }));

        console.log(`extension-labs WebSocket disconnected: ${event.code} - ${event.reason}`);
        onDisconnect?.(event);

        // Attempt reconnection for non-auth errors and if not exceeded max attempts
        if (event.code !== 1008 && reconnectAttemptsRef.current < maxReconnectAttempts) {
          const delay = reconnectDelay * Math.pow(2, reconnectAttemptsRef.current);

          setConnectionStatus(prev => ({
            ...prev,
            status: 'reconnecting',
            reconnectAttempts: prev.reconnectAttempts + 1
          }));

          console.log(`Reconnecting in ${delay}ms... (attempt ${reconnectAttemptsRef.current + 1}/${maxReconnectAttempts})`);

          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current++;
            connect();
          }, delay);
        } else if (event.code === 1008) {
          console.error('Authentication failed - not reconnecting');
          setConnectionStatus(prev => ({
            ...prev,
            lastError: 'Authentication failed. Please log in again.'
          }));
        } else if (reconnectAttemptsRef.current >= maxReconnectAttempts) {
          console.error('Max reconnection attempts reached');
          setConnectionStatus(prev => ({
            ...prev,
            lastError: 'Unable to establish connection after multiple attempts'
          }));
        }
      };

      wsRef.current.onerror = (error) => {
        clearTimeout(timeoutId);

        console.error('extension-labs WebSocket error:', error);

        setConnectionStatus(prev => ({
          ...prev,
          lastError: 'WebSocket connection error'
        }));

        onError?.(error);
      };

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);

      setConnectionStatus(prev => ({
        ...prev,
        status: 'disconnected',
        lastError: 'Failed to create WebSocket connection'
      }));
    }
  }, [endpoint, onMessage, onConnect, onDisconnect, onError, maxReconnectAttempts, reconnectDelay, connectionTimeout, connectionStatus.status]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    if (wsRef.current) {
      wsRef.current.close(1000, 'User disconnected');
      wsRef.current = null;
    }

    setConnectionStatus({
      status: 'disconnected',
      reconnectAttempts: 0
    });
  }, []);

  const sendMessage = useCallback((data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        const message = typeof data === 'string' ? data : JSON.stringify(data);
        wsRef.current.send(message);
        return true;
      } catch (error) {
        console.error('Failed to send WebSocket message:', error);
        return false;
      }
    } else {
      console.warn('WebSocket not connected, message not sent');
      return false;
    }
  }, []);

  const subscribe = useCallback((channels: string[]) => {
    return sendMessage({
      type: 'subscribe',
      data: { channels }
    });
  }, [sendMessage]);

  const unsubscribe = useCallback((channels: string[]) => {
    return sendMessage({
      type: 'unsubscribe',
      data: { channels }
    });
  }, [sendMessage]);

  const requestDashboard = useCallback((timeframe: string = '24h', force: boolean = false) => {
    return sendMessage({
      type: 'dashboard_request',
      data: { timeframe, force }
    });
  }, [sendMessage]);

  const sendPing = useCallback(() => {
    return sendMessage({
      type: 'ping',
      data: { timestamp: Date.now() }
    });
  }, [sendMessage]);

  // Connection health monitoring
  useEffect(() => {
    let healthInterval: NodeJS.Timeout;

    if (connectionStatus.status === 'connected') {
      healthInterval = setInterval(() => {
        sendPing();
      }, 30000); // Send ping every 30 seconds
    }

    return () => {
      if (healthInterval) {
        clearInterval(healthInterval);
      }
    };
  }, [connectionStatus.status, sendPing]);

  // Update uptime
  useEffect(() => {
    let uptimeInterval: NodeJS.Timeout;

    if (connectionStatus.status === 'connected' && connectionStartTimeRef.current) {
      uptimeInterval = setInterval(() => {
        setConnectionStatus(prev => ({
          ...prev,
          uptime: Date.now() - connectionStartTimeRef.current!
        }));
      }, 1000);
    }

    return () => {
      if (uptimeInterval) {
        clearInterval(uptimeInterval);
      }
    };
  }, [connectionStatus.status]);

  // Cleanup on unmount
  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close(1000, 'Component unmounted');
      }
    };
  }, [connect]);

  return {
    connectionStatus,
    sendMessage,
    subscribe,
    unsubscribe,
    requestDashboard,
    sendPing,
    connect,
    disconnect
  };
};

// Hook for specific message type handling
export const useExtensionLabsWebSocketSubscription = <T = any>(
  messageType: string,
  handler: (data: T) => void,
  options?: Partial<WebSocketOptions>
) => {
  const messageHandler = useCallback((message: WebSocketMessage) => {
    if (message.type === messageType) {
      handler(message.data as T);
    }
  }, [messageType, handler]);

  return useExtensionLabsWebSocket({
    endpoint: '/ws/extension-labs',
    onMessage: messageHandler,
    ...options
  });
};