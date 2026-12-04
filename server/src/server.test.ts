import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type { ClientToServerEvents, RoomView, RuleId, ServerToClientEvents } from '@omok/shared';
import { createOmokServer } from './app';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const GRACE_MS = 200;
const server = createOmokServer({ graceMs: GRACE_MS });
let url = '';
const clients: Client[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  clients.forEach((c) => c.disconnect());
  await server.io.close();
});

async function client(): Promise<Client> {
  const c: Client = connect(url, { transports: ['websocket'], forceNew: true });
  clients.push(c);
  await new Promise<void>((resolve) => c.on('connect', () => resolve()));
  return c;
}

/** 조건을 만족하는 room:state가 올 때까지 기다린다 */
function nextState(c: Client, pred: (v: RoomView) => boolean = () => true): Promise<RoomView> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('room:state 대기 시간 초과')), 2000);
    const handler = (v: RoomView) => {
      if (!pred(v)) return;
      clearTimeout(timer);
      c.off('room:state', handler);
      resolve(v);
    };
    c.on('room:state', handler);
  });
}

const id = () => `test-${Math.random().toString(36).slice(2, 12)}`;

async function startMatch(ruleId: RuleId = 'freestyle') {
  const a = await client();
  const b = await client();
  const aId = id();
  const bId = id();
  const created = await a.emitWithAck('room:create', { name: '가', playerId: aId, ruleId });
  if (!created.ok) throw new Error(created.error);
  const aPlaying = nextState(a, (v) => v.status === 'playing');
  const bPlaying = nextState(b, (v) => v.status === 'playing');
  const joined = await b.emitWithAck('room:join', { code: created.code.toLowerCase(), name: '나', playerId: bId });
  expect(joined.ok).toBe(true);
  const [va, vb] = await Promise.all([aPlaying, bPlaying]);
  const black = va.me.color === 'black' ? a : b;
  const white = black === a ? b : a;
  return { a, b, aId, bId, code: created.code, va, vb, black, white };
}

describe('온라인 대전', () => {
  it('방 코드로 두 명이 모이면 서로 다른 색으로 게임이 시작된다', async () => {
    const { va, vb } = await startMatch();
    expect(va.opponent?.name).toBe('나');
    expect(vb.opponent?.name).toBe('가');
    expect(new Set([va.me.color, vb.me.color])).toEqual(new Set(['black', 'white']));
  });

  it('없는 방 코드와 가득 찬 방에는 들어갈 수 없다', async () => {
    const { code } = await startMatch();
    const c = await client();
    expect(await c.emitWithAck('room:join', { code: 'ZZZZ', name: '다', playerId: id() })).toMatchObject({ ok: false });
    expect(await c.emitWithAck('room:join', { code, name: '다', playerId: id() })).toMatchObject({
      ok: false,
      error: '방이 가득 찼습니다.',
    });
  });

  it('자기 차례에만 둘 수 있고, 5목이면 서버가 승리를 판정한다', async () => {
    const { black, white } = await startMatch();
    expect(await white.emitWithAck('game:move', { x: 0, y: 0 })).toMatchObject({ ok: false, error: '상대 차례입니다.' });

    for (let i = 0; i < 4; i++) {
      expect(await black.emitWithAck('game:move', { x: i, y: 0 })).toEqual({ ok: true });
      expect(await white.emitWithAck('game:move', { x: i, y: 1 })).toEqual({ ok: true });
    }
    const finished = nextState(white, (v) => v.status === 'finished');
    await black.emitWithAck('game:move', { x: 4, y: 0 });
    expect((await finished).game.result).toMatchObject({ winner: 'black', reason: 'five' });
  });

  it('렌주룰 방에서는 서버가 흑의 금수(33)를 거부한다', async () => {
    const { black, white, va } = await startMatch('renju');
    expect(va.ruleId).toBe('renju');
    const blackMoves = [{ x: 5, y: 7 }, { x: 6, y: 7 }, { x: 7, y: 5 }, { x: 7, y: 6 }];
    for (const [i, p] of blackMoves.entries()) {
      expect(await black.emitWithAck('game:move', p)).toEqual({ ok: true });
      expect(await white.emitWithAck('game:move', { x: 0, y: i * 2 })).toEqual({ ok: true });
    }
    expect(await black.emitWithAck('game:move', { x: 7, y: 7 })).toEqual({
      ok: false,
      error: '흑은 33 금수 자리에 둘 수 없습니다.',
    });
    expect(await black.emitWithAck('game:move', { x: 10, y: 10 })).toEqual({ ok: true });
  });

  it('둘 다 재대국을 누르면 색을 바꿔 새 게임을 시작한다', async () => {
    const { a, b, va } = await startMatch();
    const finished = nextState(b, (v) => v.status === 'finished');
    a.emit('game:resign');
    expect((await finished).game.result).toMatchObject({ reason: 'resign', winner: (await finished).me.color });

    const restarted = nextState(a, (v) => v.status === 'playing');
    a.emit('game:rematch');
    b.emit('game:rematch');
    const v = await restarted;
    expect(v.me.color).not.toBe(va.me.color);
    expect(v.game.moves).toHaveLength(0);
  });

  it('연결이 끊겨도 유예 시간 안에 같은 playerId로 돌아오면 자리를 되찾는다', async () => {
    const { a, b, aId, code, va } = await startMatch();
    const away = nextState(b, (v) => v.opponent?.connected === false);
    a.disconnect();
    await away;

    const a2 = await client();
    const returned = nextState(b, (v) => v.opponent?.connected === true);
    const back = await a2.emitWithAck('room:join', { code, name: '가', playerId: aId });
    expect(back.ok).toBe(true);
    const v = await returned;
    expect(v.status).toBe('playing');
    expect(v.opponent?.color).toBe(va.me.color);
  });

  it('나가기를 누르면 유예 시간 없이 남은 사람이 바로 이긴다', async () => {
    const { a, b } = await startMatch();
    const result = nextState(b, (v) => v.status === 'finished');
    expect(await a.emitWithAck('room:leave')).toEqual({ ok: true });
    const v = await result; // 연결을 끊기 전에 이미 결과가 와야 한다
    a.disconnect();
    expect(v.game.result).toMatchObject({ reason: 'left', winner: v.me.color });
    expect(v.opponent).toBeNull();
  });

  it('유예 시간이 지나도 돌아오지 않으면 남은 사람이 이긴다', async () => {
    const { a, b } = await startMatch();
    const result = nextState(b, (v) => v.status === 'finished');
    a.disconnect();
    const v = await result;
    expect(v.game.result).toMatchObject({ reason: 'left', winner: v.me.color });
    expect(v.opponent).toBeNull();
  });
});
