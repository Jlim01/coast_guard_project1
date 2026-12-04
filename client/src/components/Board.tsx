import type { CSSProperties } from 'react';
import type { Board as BoardData, Point, Stone } from '@omok/shared';

interface BoardProps {
  board: BoardData;
  lastMove?: Point | null;
  winLine?: Point[];
  /** 마우스를 올렸을 때 미리 보여 줄 돌 색. 둘 수 없는 상태면 null */
  previewStone?: Stone | null;
  /** 둘 수 없는 자리 (렌주룰 흑의 금수). ✕로 표시하고 클릭을 막는다 */
  forbidden?: Point[];
  /** 없으면 클릭할 수 없는 판 */
  onPlay?: (p: Point) => void;
}

/** 화점: 15줄 판 기준 3-3, 3-11, 11-3, 11-11, 천원 */
function isStarPoint(size: number, x: number, y: number): boolean {
  const edge = size >= 13 ? 3 : 2;
  const mid = Math.floor(size / 2);
  const marks = [edge, mid, size - 1 - edge];
  const corner = (v: number) => v === edge || v === size - 1 - edge;
  return marks.includes(x) && marks.includes(y) && ((corner(x) && corner(y)) || (x === mid && y === mid));
}

export function Board({ board, lastMove, winLine = [], previewStone, forbidden = [], onPlay }: BoardProps) {
  const { size } = board;
  const win = new Set(winLine.map((p) => p.y * size + p.x));
  const banned = new Set(forbidden.map((p) => p.y * size + p.x));

  return (
    <div className="board" style={{ '--n': size } as CSSProperties}>
      {board.cells.map((cell, i) => {
        const x = i % size;
        const y = Math.floor(i / size);
        const edges = [x === 0 && 'l', x === size - 1 && 'r', y === 0 && 't', y === size - 1 && 'b'];
        const isLast = lastMove?.x === x && lastMove?.y === y;
        const isBanned = cell === null && banned.has(i);
        const playable = !!onPlay && cell === null && !isBanned;
        return (
          <button
            key={i}
            type="button"
            className={['cell', ...edges].filter(Boolean).join(' ')}
            disabled={!playable}
            onClick={() => onPlay?.({ x, y })}
            title={isBanned ? '금수 자리' : undefined}
            aria-label={`${x + 1}열 ${y + 1}행${cell ? (cell === 'black' ? ' 흑돌' : ' 백돌') : isBanned ? ' 금수' : ''}`}
          >
            {isStarPoint(size, x, y) && <span className="star" />}
            {isBanned && <span className="forbidden" />}
            {cell && <span className={`stone ${cell}${isLast ? ' last' : ''}${win.has(i) ? ' win' : ''}`} />}
            {playable && previewStone && <span className={`stone ghost ${previewStone}`} />}
          </button>
        );
      })}
    </div>
  );
}
