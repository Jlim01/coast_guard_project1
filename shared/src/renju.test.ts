import { describe, expect, it } from 'vitest';
import { chooseMove, createBoard, createGame, forbiddenPoints, playMove, renjuForbidden, withStone } from './index';
import type { Board, GameState, Point, Stone } from './index';

/** 좌표 목록으로 판을 직접 만든다 (차례와 무관하게 금수 판정만 볼 때) */
function board(black: Point[], white: Point[] = []): Board {
  let b = createBoard();
  for (const p of black) b = withStone(b, p, 'black');
  for (const p of white) b = withStone(b, p, 'white');
  return b;
}

/** 판 상태를 그대로 가진 렌주룰 게임 */
function game(b: Board, turn: Stone): GameState {
  return { ...createGame('renju'), board: b, turn };
}

const row = (y: number, xs: number[]) => xs.map((x) => ({ x, y }));
const col = (x: number, ys: number[]) => ys.map((y) => ({ x, y }));

describe('렌주룰 금수 (흑)', () => {
  it('장목: 6목 이상이 되는 자리', () => {
    expect(renjuForbidden(board(row(7, [2, 3, 4, 6, 7])), { x: 5, y: 7 })).toBe('장목');
  });

  it('44: 두 방향에서 4가 동시에 생기는 자리', () => {
    expect(renjuForbidden(board([...row(7, [4, 5, 6]), ...col(7, [4, 5, 6])]), { x: 7, y: 7 })).toBe('44');
  });

  it('44: 한 줄 안에서 4가 두 개 생기는 자리 (X_XXX_X)', () => {
    expect(renjuForbidden(board(row(7, [3, 5, 7, 9])), { x: 6, y: 7 })).toBe('44');
  });

  it('33: 열린 3이 두 개 동시에 생기는 자리', () => {
    expect(renjuForbidden(board([...row(7, [5, 6]), ...col(7, [5, 6])]), { x: 7, y: 7 })).toBe('33');
  });

  it('33: 띈 3(X_XX)도 열린 3으로 친다', () => {
    expect(renjuForbidden(board([...row(7, [4, 6]), ...col(7, [5, 6])]), { x: 7, y: 7 })).toBe('33');
  });

  it('한쪽이 막힌 3은 열린 3이 아니므로 33이 아니다', () => {
    const b = board([...row(7, [5, 6]), ...col(7, [5, 6])], [{ x: 8, y: 7 }]);
    expect(renjuForbidden(b, { x: 7, y: 7 })).toBeNull();
  });

  it('43은 금수가 아니다', () => {
    expect(renjuForbidden(board([...row(7, [4, 5, 6]), ...col(7, [5, 6])]), { x: 7, y: 7 })).toBeNull();
  });

  it('5목이 되는 자리는 다른 금수와 겹쳐도 둘 수 있다', () => {
    // 가로는 정확히 5목, 세로·대각선은 33 모양
    const b = board([...row(7, [3, 4, 5, 6]), ...col(7, [5, 6]), { x: 8, y: 8 }, { x: 9, y: 9 }]);
    expect(renjuForbidden(b, { x: 7, y: 7 })).toBeNull();
  });

  it('열린 4로 가는 자리가 금수인 3은 3으로 치지 않는다', () => {
    // 가로 _BB(p)_ 의 열린 4 자리 (4,7)과 (8,7)이 모두 44 금수가 되도록 세로·대각선에 돌을 배치
    const black = [
      ...row(7, [5, 6]),
      ...col(4, [4, 5, 6]),
      { x: 1, y: 4 }, { x: 2, y: 5 }, { x: 3, y: 6 },
      ...col(8, [8, 9, 10]),
      { x: 11, y: 4 }, { x: 10, y: 5 }, { x: 9, y: 6 },
      ...col(7, [5, 6]),
    ];
    const b = board(black);
    expect(renjuForbidden(b, { x: 4, y: 7 })).toBe('44');
    expect(renjuForbidden(b, { x: 8, y: 7 })).toBe('44');
    // 가로 3은 가짜 3이므로, 세로 3 하나만 있어 33이 아니다
    expect(renjuForbidden(b, { x: 7, y: 7 })).toBeNull();
  });
});

describe('렌주룰 진행', () => {
  it('흑은 정확히 5목이면 승리', () => {
    const out = playMove(game(board(row(7, [3, 4, 5, 6])), 'black'), { x: 7, y: 7 });
    expect(out.ok && out.state.result).toMatchObject({ winner: 'black', reason: 'five' });
  });

  it('흑은 금수 자리에 둘 수 없다', () => {
    const out = playMove(game(board([...row(7, [5, 6]), ...col(7, [5, 6])]), 'black'), { x: 7, y: 7 });
    expect(out).toEqual({ ok: false, error: '흑은 33 금수 자리에 둘 수 없습니다.' });
  });

  it('백은 금수가 없고 장목도 승리', () => {
    const b = board([], row(7, [2, 3, 4, 6, 7]));
    const out = playMove(game(b, 'white'), { x: 5, y: 7 });
    expect(out.ok && out.state.result).toMatchObject({ winner: 'white', reason: 'five' });
    expect(forbiddenPoints(game(board([...row(7, [5, 6]), ...col(7, [5, 6])]), 'white'))).toEqual([]);
  });

  it('흑 차례에는 금수 자리 목록을 알려 준다', () => {
    const pts = forbiddenPoints(game(board([...row(7, [5, 6]), ...col(7, [5, 6])]), 'black'));
    expect(pts).toContainEqual({ x: 7, y: 7 });
  });

  it('AI(흑)는 금수 자리에 두지 않는다', () => {
    // (7,7)이 유일하게 점수가 높은 자리지만 33 금수
    const s = game(board([...row(7, [5, 6]), ...col(7, [5, 6])], [{ x: 0, y: 0 }, { x: 14, y: 14 }, { x: 0, y: 14 }]), 'black');
    for (let i = 0; i < 5; i++) expect(chooseMove(s)).not.toEqual({ x: 7, y: 7 });
  });
});
