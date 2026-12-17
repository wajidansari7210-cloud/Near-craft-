import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifySessionToken } from './security.ts';

const userSockets = new Map<number, Set<WebSocket>>();

export interface RealtimeEvent {
  type: 'notification:new' | 'chat:message' | 'order:updated' | 'connected';
  payload: unknown;
}

export function attachWebSocketServer(server: HttpServer): void {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket, req) => {
    let authenticatedUserId: number | null = null;

    try {
      const url = new URL(req.url ?? '/ws', 'http://localhost');
      const token = url.searchParams.get('token');
      if (token) {
        const verified = verifySessionToken(token);
        if (verified) {
          authenticatedUserId = verified.userId;
          registerSocket(authenticatedUserId, socket);
        }
      }
    } catch {
      // Ignore malformed query string; allow auth message handshake below
    }

    socket.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string; token?: string };
        if (parsed.type === 'auth' && typeof parsed.token === 'string') {
          const verified = verifySessionToken(parsed.token);
          if (verified) {
            if (authenticatedUserId && authenticatedUserId !== verified.userId) {
              unregisterSocket(authenticatedUserId, socket);
            }
            authenticatedUserId = verified.userId;
            registerSocket(authenticatedUserId, socket);
          }
        }
      } catch {
        // Ignore invalid JSON frames
      }
    });

    socket.on('close', () => {
      if (authenticatedUserId !== null) {
        unregisterSocket(authenticatedUserId, socket);
      }
    });
  });
}

function registerSocket(userId: number, socket: WebSocket): void {
  let set = userSockets.get(userId);
  if (!set) {
    set = new Set();
    userSockets.set(userId, set);
  }
  set.add(socket);
  sendToSocket(socket, { type: 'connected', payload: { userId } });
}

function unregisterSocket(userId: number, socket: WebSocket): void {
  const set = userSockets.get(userId);
  if (!set) return;
  set.delete(socket);
  if (set.size === 0) {
    userSockets.delete(userId);
  }
}

function sendToSocket(socket: WebSocket, event: RealtimeEvent): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(event));
  }
}

export function emitToUser(userId: number, event: RealtimeEvent): void {
  const set = userSockets.get(userId);
  if (!set) return;
  for (const sock of set) {
    sendToSocket(sock, event);
  }
}
