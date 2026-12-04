import { DIRECTIONS, getCell, inBounds, lineThrough } from '../board';
import type { Board, Cell, Point } from '../board';
import type { Rule } from './rule';

/**
 * 렌주룰: 흑만 금수(장목·44·33)가 있고 정확히 5목이어야 이긴다. 백은 제한 없이 5목 이상이면 승리.
 *
 * 판정 순서 (흑이 p에 둘 때)
 *  1. 어느 방향이든 정확히 5목이 되면 → 승리 수이므로 금수가 아님
 *  2. 6목 이상이 생기면 → 장목
 *  3. 4가 두 개 이상 생기면 → 44 (한 줄 안의 쌍4 포함)
 *  4. 열린 3이 두 개 이상 생기면 → 33
 *     열린 3 = 한 수 더 두면 열린 4(양쪽 모두 5목 자리)가 되는 3. 단 그 한 수가 금수면 3이 아니다(재귀).
 */

const BLACK = 'black' as const;
/** 33 판정의 재귀 깊이 제한 (실전에서 이 이상 얽히는 경우는 사실상 없다) */
const MAX_DEPTH = 4;

export type ForbiddenKind = '장목' | '44' | '33';

const step = (p: Point, dir: Point, i: number): Point => ({ x: p.x + dir.x * i, y: p.y + dir.y * i });

const isEmpty = (b: Board, q: Point) => inBounds(b, q.x, q.y) && getCell(b, q.x, q.y) === null;

/** 계산용 판(복사본)을 직접 바꿨다가 되돌린다. 매번 복사하는 것보다 훨씬 빠르다 */
function put(b: Board, q: Point, v: Cell) {
  b.cells[q.y * b.size + q.x] = v;
}

/** p 양쪽 4칸 안에 있는 흑돌 수 (가능성 없는 방향을 빨리 건너뛰기 위한 필터) */
function blacksNear(b: Board, p: Point, dir: Point): number {
  let n = 0;
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const q = step(p, dir, i);
    if (getCell(b, q.x, q.y) === BLACK) n++;
  }
  return n;
}

/** 흑 p가 놓인 판에서, 빈 칸 하나를 더 두면 p를 포함해 dir 방향 정확히 5목이 되는 자리들의 오프셋 */
function fivePoints(b: Board, p: Point, dir: Point): number[] {
  const out: number[] = [];
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const q = step(p, dir, i);
    if (!isEmpty(b, q)) continue;
    put(b, q, BLACK);
    const line = lineThrough(b, q, BLACK, dir);
    if (line.length === 5 && line.some((s) => s.x === p.x && s.y === p.y)) out.push(i);
    put(b, q, null);
  }
  return out;
}

/** 5목 자리가 정확히 두 개이고 5칸 떨어져 있으면 열린 4(_XXXX_) */
const isOpenFour = (points: number[]) => points.length === 2 && Math.abs(points[0] - points[1]) === 5;

/** 한 방향의 4 개수. 열린 4는 1개, 한 줄 안의 쌍4(X_XXX_X 등)는 2개 */
function fourCount(points: number[]): number {
  if (isOpenFour(points)) return 1;
  return Math.min(points.length, 2);
}

function isOpenThree(b: Board, p: Point, dir: Point, depth: number): boolean {
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const q = step(p, dir, i);
    if (!isEmpty(b, q)) continue;
    put(b, q, BLACK);
    const makesOpenFour = isOpenFour(fivePoints(b, p, dir));
    put(b, q, null);
    if (makesOpenFour && forbiddenAt(b, q, depth + 1) === null) return true;
  }
  return false;
}

/** b의 빈 칸 p에 흑을 둘 때의 금수 종류. b는 계산 중에 바뀌었다가 원래대로 돌아온다 */
function forbiddenAt(b: Board, p: Point, depth: number): ForbiddenKind | null {
  put(b, p, BLACK);
  try {
    let overline = false;
    for (const dir of DIRECTIONS) {
      const n = lineThrough(b, p, BLACK, dir).length;
      if (n === 5) return null;
      if (n > 5) overline = true;
    }
    if (overline) return '장목';

    let fours = 0;
    const fourDirs = new Set<Point>();
    for (const dir of DIRECTIONS) {
      if (blacksNear(b, p, dir) < 3) continue;
      const c = fourCount(fivePoints(b, p, dir));
      if (c > 0) {
        fours += c;
        fourDirs.add(dir);
      }
    }
    if (fours >= 2) return '44';
    if (depth >= MAX_DEPTH) return null;

    let threes = 0;
    for (const dir of DIRECTIONS) {
      if (fourDirs.has(dir) || blacksNear(b, p, dir) < 2) continue;
      if (isOpenThree(b, p, dir, depth)) threes++;
    }
    if (threes >= 2) return '33';
    return null;
  } finally {
    put(b, p, null);
  }
}

/** 빈 칸 p가 흑의 금수인지. 판은 바꾸지 않는다 */
export function renjuForbidden(board: Board, p: Point): ForbiddenKind | null {
  return forbiddenAt({ size: board.size, cells: board.cells.slice() }, p, 0);
}

export const renju: Rule = {
  name: '렌주룰',
  description: '흑은 33·44·장목 금지, 정확히 5목이어야 승리',
  checkMove(board, p, stone) {
    if (stone !== BLACK) return { ok: true };
    const kind = renjuForbidden(board, p);
    return kind ? { ok: false, reason: `흑은 ${kind} 금수 자리에 둘 수 없습니다.` } : { ok: true };
  },
  findWin(board, p, stone) {
    for (const dir of DIRECTIONS) {
      const line = lineThrough(board, p, stone, dir);
      if (stone === BLACK ? line.length === 5 : line.length >= 5) return line;
    }
    return null;
  },
};
