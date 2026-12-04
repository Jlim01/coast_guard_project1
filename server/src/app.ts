import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { RECONNECT_GRACE_MS } from '@omok/shared';
import type { AckResult } from '@omok/shared';
import { RoomManager } from './rooms';
import type { OmokServer } from './rooms';

/** 개발(src/)과 배포(dist/) 모두 server/ 바로 아래에서 실행되므로 같은 상대 경로가 된다 */
const CLIENT_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createOmokServer({ graceMs = RECONNECT_GRACE_MS } = {}) {
  const app = express();
  const httpServer = createServer(app);
  const io: OmokServer = new Server(httpServer);
  const rooms = new RoomManager(io, graceMs);

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, rooms: rooms.roomCount });
  });

  if (existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
  } else {
    app.get('/', (_req, res) => {
      res.type('text').send('클라이언트 빌드가 없습니다. 개발 중에는 http://localhost:5173 을 여세요.');
    });
  }

  io.on('connection', (socket) => {
    // ack는 클라이언트가 보내는 값이라 함수가 아닐 수도 있다
    const reply = (ack: unknown, result: AckResult<object>) => {
      if (typeof ack === 'function') ack(result);
    };
    socket.on('room:create', (payload, ack) => reply(ack, rooms.create(socket, payload)));
    socket.on('room:join', (payload, ack) => reply(ack, rooms.join(socket, payload)));
    socket.on('room:leave', (ack) => {
      rooms.leave(socket);
      reply(ack, { ok: true });
    });
    socket.on('game:move', (point, ack) => reply(ack, rooms.move(socket, point)));
    socket.on('game:resign', () => rooms.resign(socket));
    socket.on('game:rematch', () => rooms.rematch(socket));
    socket.on('disconnect', () => rooms.disconnect(socket));
  });

  return { app, httpServer, io, rooms };
}
