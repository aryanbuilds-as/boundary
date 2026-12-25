import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../services/tokenService.js';
import { logger } from '../utils/logger.js';

export function setupSocketServer(httpServer) {
  const allowedOrigins = env.clientUrl.split(',').map((s) => s.trim());

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  // Authenticate optionally (public viewers can join match/tournament rooms)
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const payload = verifyAccessToken(token);
        socket.userId = String(payload.sub);
      } catch {
        // Proceed as unauthenticated viewer
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }

    socket.on('join:match', (matchId) => {
      if (matchId && /^[a-fA-F0-9]{24}$/.test(String(matchId))) {
        socket.join(`match:${matchId}`);
      }
    });

    socket.on('leave:match', (matchId) => {
      socket.leave(`match:${matchId}`);
    });

    socket.on('join:tournament', (tournamentId) => {
      if (tournamentId && /^[a-fA-F0-9]{24}$/.test(String(tournamentId))) {
        socket.join(`tournament:${tournamentId}`);
      }
    });

    socket.on('leave:tournament', (tournamentId) => {
      socket.leave(`tournament:${tournamentId}`);
    });

    socket.on('disconnect', () => {
      // handled automatically by socket.io
    });
  });

  logger.info('Socket.IO initialized');
  return io;
}
