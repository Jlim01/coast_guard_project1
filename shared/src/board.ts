export type Stone = 'black' | 'white';
export type Cell = Stone | null;

export interface Point {
  x: number;
  y: number;
}

/** 칸은 행 우선(row-major)으로 저장: index = y * size + x */
export interface Board {
  size: number;
  cells: Cell[];
}

export const BOARD_SIZE = 15;

/** 가로, 세로, 대각선(↘), 반대 대각선(↗) */
export const DIRECTIONS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
];

export const opponentOf = (stone: Stone): Stone => (stone === 'black' ? 'white' : 'black');

export function createBoard(size = BOARD_SIZE): Board {
  return { size, cells: new Array<Cell>(size * size).fill(null) };
}

export function inBounds(board: Board, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < board.size && y < board.size;
}

export function getCell(board: Board, x: number, y: number): Cell {
  return inBounds(board, x, y) ? board.cells[y * board.size + x] : null;
}

export function withStone(board: Board, p: Point, stone: Cell): Board {
  const cells = board.cells.slice();
  cells[p.y * board.size + p.x] = stone;
  return { size: board.size, cells };
}

/**
 * p를 지나는 dir 방향 직선에서 stone과 같은 색으로 연속된 점들을 반환한다.
 * p 자체도 stone이라고 가정하고 포함한다.
 */
export function lineThrough(board: Board, p: Point, stone: Stone, dir: Point): Point[] {
  const back: Point[] = [];
  for (let i = 1; getCell(board, p.x - dir.x * i, p.y - dir.y * i) === stone; i++) {
    back.push({ x: p.x - dir.x * i, y: p.y - dir.y * i });
  }
  const forward: Point[] = [];
  for (let i = 1; getCell(board, p.x + dir.x * i, p.y + dir.y * i) === stone; i++) {
    forward.push({ x: p.x + dir.x * i, y: p.y + dir.y * i });
  }
  return [...back.reverse(), p, ...forward];
}
