import { BOARD_SIZE, createBoard, getCell, inBounds, opponentOf, withStone } from './board';
import type { Board, Point, Stone } from './board';
import { getRule } from './rules';
import type { RuleId } from './rules';

export interface Move extends Point {
  stone: Stone;
}

export type GameResult =
  | { winner: Stone; reason: 'five'; line: Point[] }
  | { winner: Stone; reason: 'resign' | 'left' }
  | { winner: null; reason: 'draw' };

/** 직렬화 가능한 순수 데이터. 서버가 그대로 클라이언트에 보낸다. */
export interface GameState {
  ruleId: RuleId;
  board: Board;
  turn: Stone;
  moves: Move[];
  result: GameResult | null;
}

export type MoveOutcome = { ok: true; state: GameState } | { ok: false; error: string };

export function createGame(ruleId: RuleId, size = BOARD_SIZE): GameState {
  return { ruleId, board: createBoard(size), turn: 'black', moves: [], result: null };
}

/** 착수 가능한지 검사만 한다 (AI도 사용) */
export function canPlay(state: GameState, p: Point, stone: Stone = state.turn): boolean {
  return (
    !state.result &&
    inBounds(state.board, p.x, p.y) &&
    getCell(state.board, p.x, p.y) === null &&
    getRule(state.ruleId).checkMove(state.board, p, stone).ok
  );
}

/** 현재 차례의 돌이 규칙상 둘 수 없는 빈 칸들 (렌주룰 흑의 금수 표시용). 자유룰이면 항상 빈 배열 */
export function forbiddenPoints(state: GameState): Point[] {
  if (state.result) return [];
  const rule = getRule(state.ruleId);
  const { board } = state;
  const out: Point[] = [];
  for (let y = 0; y < board.size; y++) {
    for (let x = 0; x < board.size; x++) {
      const p = { x, y };
      if (getCell(board, x, y) === null && !rule.checkMove(board, p, state.turn).ok) out.push(p);
    }
  }
  return out;
}

export function playMove(state: GameState, p: Point): MoveOutcome {
  if (state.result) return { ok: false, error: '이미 끝난 게임입니다.' };
  if (!inBounds(state.board, p.x, p.y)) return { ok: false, error: '판 밖입니다.' };
  if (getCell(state.board, p.x, p.y) !== null) return { ok: false, error: '이미 돌이 있는 자리입니다.' };

  const rule = getRule(state.ruleId);
  const stone = state.turn;
  const check = rule.checkMove(state.board, p, stone);
  if (!check.ok) return { ok: false, error: check.reason };

  const board = withStone(state.board, p, stone);
  const moves = [...state.moves, { x: p.x, y: p.y, stone }];
  const line = rule.findWin(board, p, stone);

  let result: GameResult | null = null;
  if (line) result = { winner: stone, reason: 'five', line };
  else if (moves.length === board.size * board.size) result = { winner: null, reason: 'draw' };

  return { ok: true, state: { ...state, board, moves, turn: opponentOf(stone), result } };
}

/** 기권·이탈 등 판 밖의 이유로 게임을 끝낸다 */
export function endGame(state: GameState, winner: Stone, reason: 'resign' | 'left'): GameState {
  if (state.result) return state;
  return { ...state, result: { winner, reason } };
}

/** 수를 처음부터 다시 두어 count수 이전 상태를 만든다 (무르기) */
export function undoMoves(state: GameState, count: number): GameState {
  const keep = state.moves.slice(0, Math.max(0, state.moves.length - count));
  let next = createGame(state.ruleId, state.board.size);
  for (const m of keep) {
    const out = playMove(next, m);
    if (!out.ok) throw new Error(`무르기 재생 실패: ${out.error}`);
    next = out.state;
  }
  return next;
}
