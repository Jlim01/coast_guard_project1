import { describe, expect, it } from 'vitest';
import { chooseMove, createGame, endGame, playMove, undoMoves } from './index';
import type { GameState, Point } from './index';

/** 흑/백 번갈아 순서대로 둔다 */
function play(points: Point[], state = createGame('freestyle')): GameState {
  for (const p of points) {
    const out = playMove(state, p);
    if (!out.ok) throw new Error(`${p.x},${p.y}: ${out.error}`);
    state = out.state;
  }
  return state;
}

/** 흑 수와 백 수를 각각 주면 번갈아 섞는다 */
function interleave(black: Point[], white: Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < Math.max(black.length, white.length); i++) {
    if (black[i]) out.push(black[i]);
    if (white[i]) out.push(white[i]);
  }
  return out;
}

const row = (y: number, xs: number[]) => xs.map((x) => ({ x, y }));

describe('게임 진행', () => {
  it('흑이 먼저 두고 차례가 번갈아 바뀐다', () => {
    const s = play([{ x: 7, y: 7 }]);
    expect(s.turn).toBe('white');
    expect(s.board.cells[7 * 15 + 7]).toBe('black');
  });

  it('돌이 있는 자리와 판 밖에는 둘 수 없다', () => {
    const s = play([{ x: 7, y: 7 }]);
    expect(playMove(s, { x: 7, y: 7 }).ok).toBe(false);
    expect(playMove(s, { x: 15, y: 0 }).ok).toBe(false);
    expect(playMove(s, { x: -1, y: 0 }).ok).toBe(false);
    expect(playMove(s, { x: 1.5, y: 0 }).ok).toBe(false);
  });

  it('가로 5목이면 승리하고 승리 줄을 돌려준다', () => {
    const s = play(interleave(row(0, [0, 1, 2, 3, 4]), row(1, [0, 1, 2, 3])));
    expect(s.result).toMatchObject({ winner: 'black', reason: 'five' });
    expect(s.result && 'line' in s.result ? s.result.line.length : 0).toBe(5);
  });

  it('대각선 5목도 승리한다', () => {
    const diag = [0, 1, 2, 3, 4].map((i) => ({ x: 4 - i, y: 10 + i }));
    const s = play(interleave(row(0, [0, 2, 4, 6, 8]), diag));
    expect(s.result).toMatchObject({ winner: 'white', reason: 'five' });
  });

  it('자유룰에서 장목(6목)도 승리한다', () => {
    // 흑: 0,1,2, 4,5 → 마지막에 3을 두면 6목
    const s = play(interleave(row(0, [0, 1, 2, 4, 5, 3]), row(5, [0, 2, 4, 6, 8])));
    expect(s.result).toMatchObject({ winner: 'black', reason: 'five' });
    expect(s.result && 'line' in s.result ? s.result.line.length : 0).toBe(6);
  });

  it('4목은 승리가 아니다', () => {
    const s = play(interleave(row(0, [0, 1, 2, 3]), row(1, [0, 1, 2])));
    expect(s.result).toBeNull();
  });

  it('끝난 게임에는 둘 수 없다', () => {
    const s = play(interleave(row(0, [0, 1, 2, 3, 4]), row(1, [0, 1, 2, 3])));
    expect(playMove(s, { x: 10, y: 10 }).ok).toBe(false);
  });

  it('판이 다 차면 무승부', () => {
    let s = createGame('freestyle', 3); // 3x3 판에서는 5목이 불가능
    for (let i = 0; i < 9; i++) s = play([{ x: i % 3, y: Math.floor(i / 3) }], s);
    expect(s.result).toEqual({ winner: null, reason: 'draw' });
  });

  it('기권하면 상대가 승리', () => {
    const s = endGame(play([{ x: 7, y: 7 }]), 'white', 'resign');
    expect(s.result).toEqual({ winner: 'white', reason: 'resign' });
  });

  it('무르기는 이전 상태로 되돌린다', () => {
    const s = play([{ x: 7, y: 7 }, { x: 8, y: 8 }, { x: 9, y: 9 }]);
    const u = undoMoves(s, 2);
    expect(u.moves).toHaveLength(1);
    expect(u.turn).toBe('white');
    expect(u.board.cells[8 * 15 + 8]).toBeNull();
  });
});

describe('AI', () => {
  it('빈 판에서는 중앙에 둔다', () => {
    expect(chooseMove(createGame('freestyle'))).toEqual({ x: 7, y: 7 });
  });

  it('이길 수 있으면 이긴다', () => {
    // 흑 4개(7~10,7), 백 차례 아님 → 흑 차례가 되도록 백 4수
    const s = play(interleave(row(7, [7, 8, 9, 10]), [...row(0, [0, 2, 4, 6])]));
    const out = playMove(s, chooseMove(s)!);
    expect(out.ok && out.state.result).toMatchObject({ winner: 'black', reason: 'five' });
  });

  it('상대의 4를 막는다', () => {
    // 흑이 열린 4가 아닌 막힌 4를 만들어 둔 상태에서 백 차례
    const s = play(interleave(row(7, [7, 8, 9, 10]), [{ x: 6, y: 7 }, ...row(0, [0, 2])]));
    expect(s.turn).toBe('white');
    expect(chooseMove(s)).toEqual({ x: 11, y: 7 });
  });

  it('상대의 열린 3을 막는다', () => {
    const s = play(interleave(row(7, [6, 7, 8]), row(0, [0, 14])));
    expect(s.turn).toBe('white');
    const p = chooseMove(s)!;
    expect(p.y).toBe(7);
    expect([5, 9]).toContain(p.x);
  });
});
