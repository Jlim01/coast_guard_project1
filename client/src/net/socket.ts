import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@omok/shared';

export type OmokSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** 같은 주소의 서버에 연결한다 (개발 중에는 Vite 프록시가 3000번으로 넘겨줌) */
export const socket: OmokSocket = io({ autoConnect: false });

const PLAYER_ID_KEY = 'omok.playerId';
const ROOM_KEY = 'omok.room';
const NAME_KEY = 'omok.name';

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 탭마다 다른 플레이어 ID (sessionStorage). 새로고침해도 유지되어 같은 자리로 재접속할 수 있고,
 * 탭을 두 개 열면 서로 다른 플레이어가 되어 혼자서도 온라인 대전을 시험할 수 있다.
 */
export function getPlayerId(): string {
  let id = sessionStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = randomId();
    sessionStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export const savedRoom = {
  get: () => sessionStorage.getItem(ROOM_KEY),
  set: (code: string) => sessionStorage.setItem(ROOM_KEY, code),
  clear: () => sessionStorage.removeItem(ROOM_KEY),
};

export const savedName = {
  get: () => localStorage.getItem(NAME_KEY) ?? '',
  set: (name: string) => localStorage.setItem(NAME_KEY, name),
};
