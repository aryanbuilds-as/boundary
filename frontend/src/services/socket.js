import { io } from 'socket.io-client';
import { getStoredAccessToken } from './api.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

let socketInstance = null;

export function getSocket() {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      auth: () => ({ token: getStoredAccessToken() || undefined }),
    });
  }
  return socketInstance;
}
