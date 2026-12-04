import { useEffect, useMemo, useState } from 'react';
import { RULES, chooseMove, createGame, forbiddenPoints, playMove, undoMoves } from '@omok/shared';
import type { GameState, RuleId, Stone } from '@omok/shared';
import { Board } from '../components/Board';
import { PlayerBar } from '../components/PlayerBar';
import { COLOR_NAME, resultText } from '../labels';

const AI_DELAY_MS = 350;

interface LocalGameProps {
  ruleId: RuleId;
  /** null이면 둘이서 두기, 아니면 AI가 맡는 색 */
  aiColor: Stone | null;
  onExit: () => void;
}

/** 로컬 2인과 AI 대전. 서버 없이 브라우저 안에서만 동작한다 */
export function LocalGame({ ruleId, aiColor, onExit }: LocalGameProps) {
  const [game, setGame] = useState<GameState>(() => createGame(ruleId));
  const [error, setError] = useState('');

  const aiTurn = aiColor !== null && !game.result && game.turn === aiColor;
  const forbidden = useMemo(() => (aiTurn ? [] : forbiddenPoints(game)), [aiTurn, game]);

  useEffect(() => {
    if (!aiTurn) return;
    const timer = setTimeout(() => {
      setGame((g) => {
        const p = chooseMove(g);
        const out = p && playMove(g, p);
        return out && out.ok ? out.state : g;
      });
    }, AI_DELAY_MS);
    return () => clearTimeout(timer);
  }, [aiTurn, game]);

  const play = (p: { x: number; y: number }) => {
    if (aiTurn) return;
    const out = playMove(game, p);
    if (out.ok) {
      setGame(out.state);
      setError('');
    } else setError(out.error);
  };

  /** AI 대전에서는 내 수가 하나 빠질 때까지(= 다시 내 차례가 될 때까지) 되돌린다 */
  const undoCount = (() => {
    if (aiTurn || game.moves.length === 0) return 0;
    if (aiColor === null) return 1;
    const lastMine = game.moves.findLastIndex((m) => m.stone !== aiColor);
    return lastMine === -1 ? 0 : game.moves.length - lastMine;
  })();

  const names: Record<Stone, string> =
    aiColor === null
      ? { black: '흑', white: '백' }
      : aiColor === 'black'
        ? { black: 'AI', white: '나' }
        : { black: '나', white: 'AI' };

  const status = game.result
    ? resultText(game.result, names)
    : aiTurn
      ? 'AI가 생각 중…'
      : aiColor !== null
        ? `내 차례 (${COLOR_NAME[game.turn]})`
        : `${COLOR_NAME[game.turn]} 차례`;

  return (
    <div className="game">
      <PlayerBar game={game} players={{ black: { name: names.black }, white: { name: names.white } }} />
      <p className={`status${game.result ? ' done' : ''}`}>{status}</p>
      <Board
        board={game.board}
        lastMove={game.moves.at(-1)}
        winLine={game.result?.reason === 'five' ? game.result.line : []}
        previewStone={game.result || aiTurn ? null : game.turn}
        forbidden={forbidden}
        onPlay={game.result || aiTurn ? undefined : play}
      />
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button disabled={undoCount === 0} onClick={() => setGame(undoMoves(game, undoCount))}>
          무르기
        </button>
        <button onClick={() => setGame(createGame(ruleId))}>새 게임</button>
        <button onClick={onExit}>메뉴로</button>
      </div>
      <p className="hint">{RULES[ruleId].name}</p>
    </div>
  );
}
