import type { Board, Point, Stone } from '../board';

export type MoveCheck = { ok: true } | { ok: false; reason: string };

/**
 * 오목 규칙. 렌주룰 같은 새 규칙은 이 인터페이스를 구현해 rules/index.ts의 RULES에 등록하면
 * 로컬·AI·온라인 모드 모두에 적용된다.
 */
export interface Rule {
  readonly name: string;
  readonly description: string;
  /**
   * 규칙에 따른 착수 제한(금수 등)만 판단한다.
   * 판 밖·이미 돌이 있는 칸·차례 검사는 game.ts가 먼저 하므로 여기서는 빈 칸이라고 가정한다.
   */
  checkMove(board: Board, p: Point, stone: Stone): MoveCheck;
  /** board는 p에 stone이 놓인 직후의 상태. 승리했다면 강조할 돌들의 좌표를, 아니면 null을 반환 */
  findWin(board: Board, p: Point, stone: Stone): Point[] | null;
}
