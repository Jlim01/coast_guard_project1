import type { Point, Stone } from './board';
import type { GameState } from './game';
import type { RuleId } from './rules';

/** 온라인 대전 Socket.IO 메시지 정의. 서버와 클라이언트가 같은 타입을 쓴다. */

export const ROOM_CODE_LENGTH = 4;
/** 헷갈리는 글자(0/O, 1/I/L)를 뺀 방 코드 문자 */
export const ROOM_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const NAME_MAX_LENGTH = 12;
/** 연결이 끊긴 플레이어를 기다려 주는 시간 */
export const RECONNECT_GRACE_MS = 30_000;

export function normalizeRoomCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

export function normalizeName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim().slice(0, NAME_MAX_LENGTH) : '';
  return name || '플레이어';
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface SeatView {
  name: string;
  /** 대기 중에는 색이 아직 정해지지 않았으므로 null */
  color: Stone | null;
  connected: boolean;
}

/** 서버가 각 플레이어에게 보내는 방 상태 (받는 사람 기준의 me/opponent) */
export interface RoomView {
  code: string;
  ruleId: RuleId;
  status: RoomStatus;
  me: SeatView;
  opponent: SeatView | null;
  game: GameState;
  rematch: { me: boolean; opponent: boolean };
}

export type AckResult<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };
export type Ack<T = unknown> = (result: AckResult<T>) => void;

export interface CreateRoomPayload {
  name: string;
  playerId: string;
  ruleId: RuleId;
}

export interface JoinRoomPayload {
  code: string;
  name: string;
  playerId: string;
}

export interface ClientToServerEvents {
  'room:create': (payload: CreateRoomPayload, ack: Ack<{ code: string }>) => void;
  /** 처음 입장과 재접속 모두 이 이벤트를 쓴다 (같은 playerId면 원래 자리로 복귀) */
  'room:join': (payload: JoinRoomPayload, ack: Ack<{ code: string }>) => void;
  /** 응답을 받은 뒤에 연결을 끊어야 한다. 바로 끊으면 서버가 "나감" 대신 "연결 끊김"으로 처리한다 */
  'room:leave': (ack: Ack) => void;
  'game:move': (point: Point, ack: Ack) => void;
  'game:resign': () => void;
  'game:rematch': () => void;
}

export interface ServerToClientEvents {
  'room:state': (view: RoomView) => void;
  'room:closed': (reason: string) => void;
}
