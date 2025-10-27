import { useEffect, useState, useRef, useCallback } from 'react';

type ConnectionStatus = 'Connecting' | 'Connected' | 'Disconnected' | 'Error';

interface UseWebSocketReturn {
  connectionStatus: ConnectionStatus;
  lastMessage: string | null;
  sendMessage: (message: string) => void;
  reconnect: () => void;
}

export function useWebSocket(url: string, options?: {
  reconnectAttempts?: number;
  reconnectInterval?: number;
}): UseWebSocketReturn {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('Disconnected');
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  
  const websocketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const reconnectAttemptsRef = useRef(0);
  
  const maxReconnectAttempts = options?.reconnectAttempts ?? 5;
  const reconnectInterval = options?.reconnectInterval ?? 3000;

  const connect = useCallback(() => {
    try {
      setConnectionStatus('Connecting');
      
      const ws = new WebSocket(url);
      websocketRef.current = ws;

      ws.onopen = () => {
        setConnectionStatus('Connected');
        reconnectAttemptsRef.current = 0;
        console.log('WebSocket connected');
      };

      ws.onmessage = (event) => {
        setLastMessage(event.data);
      };

      ws.onclose = (event) => {
        setConnectionStatus('Disconnected');
        console.log('WebSocket disconnected:', event.code, event.reason);
        
        // Attempt to reconnect if not manually closed
        if (event.code !== 1000 && reconnectAttemptsRef.current < maxReconnectAttempts) {
          reconnectAttemptsRef.current++;
          console.log(`Reconnection attempt ${reconnectAttemptsRef.current}/${maxReconnectAttempts}`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, reconnectInterval);
        }
      };

      ws.onerror = (error) => {
        setConnectionStatus('Error');
        console.error('WebSocket error:', error);
      };

    } catch (error) {
      setConnectionStatus('Error');
      console.error('Failed to create WebSocket connection:', error);
    }
  }, [url, maxReconnectAttempts, reconnectInterval]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    
    if (websocketRef.current) {
      websocketRef.current.close(1000, 'Manual disconnect');
      websocketRef.current = null;
    }
  }, []);

  const sendMessage = useCallback((message: string) => {
    if (websocketRef.current && websocketRef.current.readyState === WebSocket.OPEN) {
      websocketRef.current.send(message);
    } else {
      console.warn('WebSocket is not connected. Cannot send message:', message);
    }
  }, []);

  const reconnect = useCallback(() => {
    disconnect();
    reconnectAttemptsRef.current = 0;
    connect();
  }, [connect, disconnect]);

  useEffect(() => {
    connect();

    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  // Send ping every 30 seconds to keep connection alive
  useEffect(() => {
    if (connectionStatus === 'Connected') {
      const pingInterval = setInterval(() => {
        sendMessage('ping');
      }, 30000);

      return () => clearInterval(pingInterval);
    }
  }, [connectionStatus, sendMessage]);

  return {
    connectionStatus,
    lastMessage,
    sendMessage,
    reconnect,
  };
}
