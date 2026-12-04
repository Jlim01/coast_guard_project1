import { DIRECTIONS, getCell, inBounds, opponentOf, withStone } from './board';
import type { Board, Point, Stone } from './board';
import type { GameState } from './game';
import { getRule } from './rules';
import type { Rule } from './rules';

/**
 * 패턴 점수 기반 AI.
 * 1) 바로 이기는 수  2) 상대의 오목 막기  3) 막을 수 없는 공격(열린 4·쌍4)
 * 4) 상대의 막을 수 없는 공격 자리 선점  5) 나머지는 5칸 창(window) 점수로 평가
 * 금수 판정은 Rule에 맡기므로 렌주룰을 추가해도 그대로 동작한다.
 */
export function chooseMove(state: GameState): Point | null {
  if (state.result) return null;
  const { board } = state;
  const rule = getRule(state.ruleId);
  const me = state.turn;
  const opp = opponentOf(me);
  const center = Math.floor(board.size / 2);

  if (board.cells.every((c) => c === null)) return { x: center, y: center };

  const legal = (p: Point, s: Stone) => rule.checkMove(board, p, s).ok;
  const candidates = candidateCells(board);
  const mine = candidates.filter((p) => legal(p, me));
  if (mine.length === 0) return firstLegalCell(board, rule, me);

  // 1) 이기는 수
  const win = mine.find((p) => winsAt(board, rule, p, me));
  if (win) return win;

  // 2) 상대가 다음 수에 이기는 자리 막기
  const block = candidates.find((p) => legal(p, opp) && legal(p, me) && winsAt(board, rule, p, opp));
  if (block) return block;

  // 3) 두면 이길 자리가 두 곳 이상 생기는 수 (열린 4, 쌍4)
  const unstoppable = mine.filter((p) => countWinningSpots(withStone(board, p, me), rule, p, me) >= 2);
  if (unstoppable.length) return best(unstoppable, board, me, center);

  // 4) 상대가 같은 수를 둘 수 있는 자리를 먼저 막기 (열린 3 방어)
  const threats = mine.filter(
    (p) => legal(p, opp) && countWinningSpots(withStone(board, p, opp), rule, p, opp) >= 2,
  );
  if (threats.length) return best(threats, board, me, center);

  // 5) 점수 평가
  return best(mine, board, me, center);
}

/** 5칸 창 안의 내 돌 수에 따른 점수 (상대 돌이 섞인 창은 0점) */
const WINDOW_WEIGHTS = [0, 1, 10, 100, 1000, 100000];
const DEFENSE_FACTOR = 0.9;

function best(points: Point[], board: Board, me: Stone, center: number): Point {
  const opp = opponentOf(me);
  let bestPoint = points[0];
  let bestScore = -Infinity;
  for (const p of points) {
    const centerBias = -(Math.abs(p.x - center) + Math.abs(p.y - center)) * 0.1;
    const score =
      windowScore(board, p, me) + windowScore(board, p, opp) * DEFENSE_FACTOR + centerBias + Math.random() * 0.5;
    if (score > bestScore) {
      bestScore = score;
      bestPoint = p;
    }
  }
  return bestPoint;
}

/** p에 stone을 둔다고 가정했을 때, p를 포함하는 모든 5칸 창의 점수 합 */
export function windowScore(board: Board, p: Point, stone: Stone): number {
  let total = 0;
  for (const dir of DIRECTIONS) {
    for (let k = 0; k < 5; k++) {
      const sx = p.x - dir.x * k;
      const sy = p.y - dir.y * k;
      if (!inBounds(board, sx, sy) || !inBounds(board, sx + dir.x * 4, sy + dir.y * 4)) continue;
      let count = 0;
      let blocked = false;
      for (let i = 0; i < 5; i++) {
        const x = sx + dir.x * i;
        const y = sy + dir.y * i;
        const cell = x === p.x && y === p.y ? stone : getCell(board, x, y);
        if (cell === stone) count++;
        else if (cell !== null) {
          blocked = true;
          break;
        }
      }
      if (!blocked) total += WINDOW_WEIGHTS[count];
    }
  }
  return total;
}

function winsAt(board: Board, rule: Rule, p: Point, stone: Stone): boolean {
  return rule.findWin(withStone(board, p, stone), p, stone) !== null;
}

/** 방금 둔 p 주변에서, stone이 한 수만 더 두면 이기는 빈 칸의 개수 */
function countWinningSpots(board: Board, rule: Rule, p: Point, stone: Stone): number {
  const spots = new Set<number>();
  for (const dir of DIRECTIONS) {
    for (let i = -4; i <= 4; i++) {
      const q = { x: p.x + dir.x * i, y: p.y + dir.y * i };
      if (i === 0 || !inBounds(board, q.x, q.y) || getCell(board, q.x, q.y) !== null) continue;
      if (rule.checkMove(board, q, stone).ok && winsAt(board, rule, q, stone)) spots.add(q.y * board.size + q.x);
    }
  }
  return spots.size;
}

/** 이미 놓인 돌에서 2칸 이내의 빈 칸 */
function candidateCells(board: Board): Point[] {
  const result: Point[] = [];
  for (let y = 0; y < board.size; y++) {
    for (let x = 0; x < board.size; x++) {
      if (getCell(board, x, y) !== null) continue;
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) {
        for (let dx = -2; dx <= 2 && !near; dx++) {
          if (getCell(board, x + dx, y + dy) !== null) near = true;
        }
      }
      if (near) result.push({ x, y });
    }
  }
  return result;
}

function firstLegalCell(board: Board, rule: Rule, stone: Stone): Point | null {
  for (let y = 0; y < board.size; y++) {
    for (let x = 0; x < board.size; x++) {
      const p = { x, y };
      if (getCell(board, x, y) === null && rule.checkMove(board, p, stone).ok) return p;
    }
  }
  return null;
}
