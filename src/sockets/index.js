import { Server } from 'socket.io';
import env from '../config/env.js';
import prisma from '../config/prisma.js';
import { verifyAccessToken } from '../utils/tokens.js';

let io = null;

export function userRoom(userId) {
  return `user:${userId}`;
}

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
    serveClient: false,
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (typeof socket.handshake.headers.authorization === 'string'
          ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, '')
          : null);

      if (!token) return next(new Error('Authentication required'));

      let payload;
      try {
        payload = verifyAccessToken(token);
      } catch {
        return next(new Error('Invalid or expired token'));
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, status: true, tokenVersion: true },
      });
      if (!user || user.status !== 'ACTIVE') {
        return next(new Error('Account is not active'));
      }
      const tokenVersion = Number.isInteger(payload.ver) ? payload.ver : 0;
      if (tokenVersion !== user.tokenVersion) {
        return next(new Error('Token has been revoked'));
      }

      socket.userId = user.id;
      return next();
    } catch {
      return next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(userRoom(socket.userId));
    socket.emit('socket:connected', { userId: socket.userId });
  });

  return io;
}

export function getIO() {
  return io;
}

export function emitToUser(userId, event, payload) {
  if (!io || !userId) return;
  io.to(userRoom(userId)).emit(event, payload);
}

export function emitToUsers(userIds, event, payload) {
  if (!io) return;
  const unique = [...new Set(userIds.filter(Boolean))];
  for (const userId of unique) {
    io.to(userRoom(userId)).emit(event, payload);
  }
}

export function disconnectUser(userId) {
  if (!io || !userId) return;
  io.in(userRoom(userId)).disconnectSockets(true);
}

export default { initSocket, getIO, emitToUser, emitToUsers, disconnectUser, userRoom };
