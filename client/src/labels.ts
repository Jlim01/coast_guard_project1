import type { GameResult, Stone } from '@omok/shared';

export const COLOR_NAME: Record<Stone, string> = { black: '흑', white: '백' };

export function resultText(result: GameResult, names: Record<Stone, string>): string {
  if (result.winner === null) return '무승부입니다.';
  const winner = names[result.winner];
  const loser = names[result.winner === 'black' ? 'white' : 'black'];
  switch (result.reason) {
    case 'five':
      return `${winner} 승리! 오목 완성`;
    case 'resign':
      return `${loser} 기권 — ${winner} 승리`;
    case 'left':
      return `${loser}님이 나가서 ${winner} 승리`;
  }
}
