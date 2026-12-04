import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  ROOM_CODE_CHARS,
  ROOM_CODE_LENGTH,
  createGame,
  endGame,
  isRuleId,
  normalizeName,
  normalizeRoomCode,
  opponentOf,
  playMove,
} from '@omok/shared';
import type {
  AckResult,
  ClientToServerEvents,
  GameState,
  Point,
  RoomStatus,
  RoomView,
  RuleId,
  ServerToClientEvents,
  Stone,
} from '@omok/shared';

export interface SocketData {
  playerId?: string;
  roomCode?: string;
}

export type OmokServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
export type OmokSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

interface Seat {
  playerId: string;
  name: string;
  /** null이면 연결이 끊겨 재접속을 기다리는 중 */
  socketId: string | null;
  color: Stone | null;
  leaveTimer: NodeJS.Timeout | null;
}

interface Room {
  code: string;
  ruleId: RuleId;
  seats: Seat[];
  game: GameState;
  status: RoomStatus;
  /** 재대국을 요청한 playerId */
  rematch: Set<string>;
}

const MAX_ROOMS = 1000;
const PLAYER_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

const fail = (error: string): AckResult<never> => ({ ok: false, error });

/**
 * 방 코드 매칭과 온라인 대국 진행을 관리한다. 모든 상태는 메모리에만 있다.
 * 나중에 빠른 매칭(대기열)을 붙일 때는 대기열에서 두 명을 꺼내 createRoom + addSeat를 호출하면 된다.
 */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();

  constructor(
    private readonly io: OmokServer,
    private readonly graceMs: number,
  ) {}

  get roomCount(): number {
    return this.rooms.size;
  }

  create(socket: OmokSocket, payload: unknown): AckResult<{ code: string }> {
    const p = (payload ?? {}) as Record<string, unknown>;
    const playerId = parsePlayerId(p.playerId);
    if (!playerId) return fail('잘못된 요청입니다.');
    if (!isRuleId(p.ruleId)) return fail('지원하지 않는 규칙입니다.');

    this.leaveCurrent(socket);
    if (this.rooms.size >= MAX_ROOMS) return fail('서버에 방이 너무 많습니다. 잠시 후 다시 시도해 주세요.');

    const room: Room = {
      code: this.generateCode(),
      ruleId: p.ruleId,
      seats: [],
      game: createGame(p.ruleId),
      status: 'waiting',
      rematch: new Set(),
    };
    this.rooms.set(room.code, room);
    this.addSeat(room, socket, playerId, normalizeName(p.name));
    this.broadcast(room);
    return { ok: true, code: room.code };
  }

  join(socket: OmokSocket, payload: unknown): AckResult<{ code: string }> {
    const p = (payload ?? {}) as Record<string, unknown>;
    const playerId = parsePlayerId(p.playerId);
    if (!playerId) return fail('잘못된 요청입니다.');
    const code = normalizeRoomCode(p.code);
    const room = this.rooms.get(code);
    if (!room) return fail('방을 찾을 수 없습니다. 코드를 확인해 주세요.');

    const existing = room.seats.find((s) => s.playerId === playerId);
    if (existing) {
      // 재접속: 원래 자리로 복귀
      if (socket.data.roomCode !== code) this.leaveCurrent(socket);
      if (existing.socketId && existing.socketId !== socket.id) {
        const old = this.io.sockets.sockets.get(existing.socketId);
        if (old) {
          old.data.roomCode = undefined;
          old.emit('room:closed', '다른 창에서 같은 방에 접속했습니다.');
        }
      }
      this.attach(existing, socket, code);
    } else {
      if (room.seats.length >= 2) return fail('방이 가득 찼습니다.');
      this.leaveCurrent(socket);
      this.addSeat(room, socket, playerId, normalizeName(p.name));
      if (room.seats.length === 2) this.startGame(room);
    }
    this.broadcast(room);
    return { ok: true, code };
  }

  leave(socket: OmokSocket): void {
    this.leaveCurrent(socket);
  }

  move(socket: OmokSocket, point: unknown): AckResult {
    const ctx = this.context(socket);
    if (!ctx) return fail('참가 중인 방이 없습니다.');
    const { room, seat } = ctx;
    if (room.status !== 'playing') return fail('진행 중인 게임이 없습니다.');
    if (seat.color !== room.game.turn) return fail('상대 차례입니다.');
    const pt = point as Partial<Point> | null;
    if (typeof pt?.x !== 'number' || typeof pt?.y !== 'number') return fail('잘못된 좌표입니다.');

    const out = playMove(room.game, { x: pt.x, y: pt.y });
    if (!out.ok) return fail(out.error);
    room.game = out.state;
    if (room.game.result) room.status = 'finished';
    this.broadcast(room);
    return { ok: true };
  }

  resign(socket: OmokSocket): void {
    const ctx = this.context(socket);
    if (!ctx || ctx.room.status !== 'playing' || !ctx.seat.color) return;
    this.finish(ctx.room, opponentOf(ctx.seat.color), 'resign');
    this.broadcast(ctx.room);
  }

  rematch(socket: OmokSocket): void {
    const ctx = this.context(socket);
    if (!ctx) return;
    const { room, seat } = ctx;
    if (room.status !== 'finished' || room.seats.length !== 2) return;
    room.rematch.add(seat.playerId);
    if (room.rematch.size === 2) this.startGame(room, true);
    this.broadcast(room);
  }

  disconnect(socket: OmokSocket): void {
    const ctx = this.context(socket);
    if (!ctx || ctx.seat.socketId !== socket.id) return;
    const { room, seat } = ctx;
    seat.socketId = null;
    seat.leaveTimer = setTimeout(() => {
      seat.leaveTimer = null;
      if (this.rooms.get(room.code) === room && room.seats.includes(seat)) this.removeSeat(room, seat);
    }, this.graceMs);
    this.broadcast(room);
  }

  // ───────── 내부 ─────────

  private addSeat(room: Room, socket: OmokSocket, playerId: string, name: string): void {
    const seat: Seat = { playerId, name, socketId: null, color: null, leaveTimer: null };
    room.seats.push(seat);
    this.attach(seat, socket, room.code);
  }

  private attach(seat: Seat, socket: OmokSocket, code: string): void {
    if (seat.leaveTimer) clearTimeout(seat.leaveTimer);
    seat.leaveTimer = null;
    seat.socketId = socket.id;
    socket.data.playerId = seat.playerId;
    socket.data.roomCode = code;
  }

  /** 두 명이 모이면 색을 정하고 새 게임 시작. 재대국이면 색을 서로 바꾼다 */
  private startGame(room: Room, swapColors = false): void {
    const [a, b] = room.seats;
    if (swapColors && a.color && b.color) {
      a.color = opponentOf(a.color);
    } else {
      a.color = randomInt(2) === 0 ? 'black' : 'white';
    }
    b.color = opponentOf(a.color);
    room.game = createGame(room.ruleId);
    room.status = 'playing';
    room.rematch.clear();
  }

  private finish(room: Room, winner: Stone, reason: 'resign' | 'left'): void {
    room.game = endGame(room.game, winner, reason);
    room.status = 'finished';
  }

  private leaveCurrent(socket: OmokSocket): void {
    const ctx = this.context(socket);
    socket.data.roomCode = undefined;
    if (ctx) this.removeSeat(ctx.room, ctx.seat);
  }

  /** 자리를 비운다. 대국 중이었다면 남은 사람이 이기고, 방은 새 상대를 기다린다 */
  private removeSeat(room: Room, seat: Seat): void {
    if (seat.leaveTimer) clearTimeout(seat.leaveTimer);
    room.seats = room.seats.filter((s) => s !== seat);
    room.rematch.clear();

    if (room.seats.length === 0) {
      this.rooms.delete(room.code);
      return;
    }
    const [remaining] = room.seats;
    if (room.status === 'playing' && remaining.color) this.finish(room, remaining.color, 'left');
    this.broadcast(room);
  }

  private context(socket: OmokSocket): { room: Room; seat: Seat } | null {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return null;
    const room = this.rooms.get(roomCode);
    const seat = room?.seats.find((s) => s.playerId === playerId);
    return room && seat ? { room, seat } : null;
  }

  private broadcast(room: Room): void {
    for (const seat of room.seats) {
      if (seat.socketId) this.io.to(seat.socketId).emit('room:state', this.viewFor(room, seat));
    }
  }

  private viewFor(room: Room, seat: Seat): RoomView {
    const other = room.seats.find((s) => s !== seat) ?? null;
    return {
      code: room.code,
      ruleId: room.ruleId,
      status: room.status,
      me: { name: seat.name, color: seat.color, connected: seat.socketId !== null },
      opponent: other && { name: other.name, color: other.color, connected: other.socketId !== null },
      game: room.game,
      rematch: { me: room.rematch.has(seat.playerId), opponent: !!other && room.rematch.has(other.playerId) },
    };
  }

  private generateCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_CHARS[randomInt(ROOM_CODE_CHARS.length)];
      if (!this.rooms.has(code)) return code;
    }
  }
}

function parsePlayerId(value: unknown): string | null {
  return typeof value === 'string' && PLAYER_ID_PATTERN.test(value) ? value : null;
}
