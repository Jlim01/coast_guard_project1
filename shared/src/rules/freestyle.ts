import { DIRECTIONS, lineThrough } from '../board';
import type { Rule } from './rule';

/** 자유룰: 금수 없음, 5개 이상(장목 포함) 이으면 승리 */
export const freestyle: Rule = {
  name: '자유룰',
  description: '금수 없이 5개 이상 먼저 이으면 승리',
  checkMove: () => ({ ok: true }),
  findWin(board, p, stone) {
    for (const dir of DIRECTIONS) {
      const line = lineThrough(board, p, stone, dir);
      if (line.length >= 5) return line;
    }
    return null;
  },
};
