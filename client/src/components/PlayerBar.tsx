import type { GameState, Stone } from '@omok/shared';

export interface PlayerLabel {
  name: string;
  /** 온라인에서만 의미 있음. 생략하면 연결 표시를 하지 않는다 */
  connected?: boolean;
}

interface PlayerBarProps {
  game: GameState;
  players: Record<Stone, PlayerLabel>;
}

export function PlayerBar({ game, players }: PlayerBarProps) {
  return (
    <div className="player-bar">
      {(['black', 'white'] as const).map((color) => {
        const p = players[color];
        const active = !game.result && game.turn === color;
        const winner = game.result?.winner === color;
        return (
          <div key={color} className={`player${active ? ' active' : ''}${winner ? ' winner' : ''}`}>
            <span className={`stone-icon ${color}`} />
            <span className="player-name">{p.name}</span>
            {p.connected === false && <span className="badge warn">연결 끊김</span>}
            {winner && <span className="badge">승리</span>}
          </div>
        );
      })}
    </div>
  );
}
