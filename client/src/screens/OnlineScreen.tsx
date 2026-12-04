import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { RECONNECT_GRACE_MS, ROOM_CODE_LENGTH, RULES, forbiddenPoints, normalizeRoomCode } from '@omok/shared';
import type { Point, RoomView, RuleId, Stone } from '@omok/shared';
import { Board } from '../components/Board';
import { PlayerBar } from '../components/PlayerBar';
import { resultText } from '../labels';
import { getPlayerId, savedName, savedRoom, socket } from '../net/socket';

interface OnlineScreenProps {
  /** 방을 만들 때 쓸 규칙 (참가자는 방의 규칙을 따른다) */
  ruleId: RuleId;
  /** 초대 링크로 들어왔을 때의 방 코드 */
  inviteCode: string;
  onExit: () => void;
}

function setUrlRoom(code: string | null) {
  history.replaceState(null, '', code ? `?room=${code}` : location.pathname);
}

export function OnlineScreen({ ruleId, inviteCode, onExit }: OnlineScreenProps) {
  const [view, setView] = useState<RoomView | null>(null);
  const [connected, setConnected] = useState(false);
  const [name, setName] = useState(savedName.get);
  const [code, setCode] = useState(inviteCode);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nameRef = useRef(name);

  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  useEffect(() => {
    // 연결(또는 재연결)될 때마다, 참가 중이던 방이 있으면 같은 자리로 돌아간다
    const onConnect = () => {
      setConnected(true);
      const room = savedRoom.get();
      if (!room) return;
      socket.emit('room:join', { code: room, name: nameRef.current, playerId: getPlayerId() }, (res) => {
        if (res.ok) return;
        savedRoom.clear();
        setView(null);
        setError(res.error);
      });
    };
    const onDisconnect = () => setConnected(false);
    const onState = (v: RoomView) => {
      setView(v);
      savedRoom.set(v.code);
      setUrlRoom(v.code);
    };
    const onClosed = (reason: string) => {
      savedRoom.clear();
      setUrlRoom(null);
      setView(null);
      setError(reason);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onState);
    socket.on('room:closed', onClosed);
    socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onState);
      socket.off('room:closed', onClosed);
      socket.disconnect();
    };
  }, []);

  /** 내 차례일 때만 금수 자리를 표시한다 */
  const forbidden = useMemo(
    () => (view?.status === 'playing' && view.game.turn === view.me.color ? forbiddenPoints(view.game) : []),
    [view],
  );

  const handleAck = (res: { ok: true } | { ok: false; error: string }) => {
    setBusy(false);
    setError(res.ok ? '' : res.error);
  };

  const createRoom = () => {
    savedName.set(name);
    setBusy(true);
    socket.emit('room:create', { name, playerId: getPlayerId(), ruleId }, handleAck);
  };

  const joinRoom = (e: FormEvent) => {
    e.preventDefault();
    const c = normalizeRoomCode(code);
    if (c.length !== ROOM_CODE_LENGTH) return setError(`방 코드는 ${ROOM_CODE_LENGTH}자리입니다.`);
    savedName.set(name);
    setBusy(true);
    socket.emit('room:join', { code: c, name, playerId: getPlayerId() }, handleAck);
  };

  const leave = () => {
    savedRoom.clear();
    setUrlRoom(null);
    if (!view || !socket.connected) return onExit();
    // 화면을 닫으면 연결도 끊기므로, 서버가 나가기를 처리했다고 답한 뒤에 닫는다 (응답이 없어도 2초 뒤 닫음)
    socket.timeout(2000).emit('room:leave', () => onExit());
  };

  // ───────── 로비: 방 만들기 / 코드로 입장 ─────────
  if (!view) {
    return (
      <div className="online">
        <section className="panel lobby">
          <h2>온라인 대전</h2>
          {!connected && <p className="hint">서버에 연결하는 중…</p>}
          <label className="field">
            <span>닉네임</span>
            <input value={name} maxLength={12} placeholder="플레이어" onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="primary" disabled={!connected || busy} onClick={createRoom}>
            방 만들기 <small>({RULES[ruleId].name})</small>
          </button>
          <div className="divider">또는</div>
          <form className="join" onSubmit={joinRoom}>
            <input
              className="code-input"
              value={code}
              maxLength={ROOM_CODE_LENGTH}
              placeholder="방 코드"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <button type="submit" disabled={!connected || busy}>
              입장
            </button>
          </form>
          {error && <p className="error">{error}</p>}
        </section>
        <div className="actions">
          <button onClick={leave}>메뉴로</button>
        </div>
      </div>
    );
  }

  const { me, opponent, game } = view;
  const result = game.result;

  // ───────── 상대 대기 ─────────
  if (!opponent) {
    return (
      <div className="online">
        <WaitingPanel code={view.code} />
        {result && result.winner !== null && (
          <p className="status done">{result.reason === 'left' ? '상대가 나가서 승리했습니다.' : '게임이 끝났습니다.'}</p>
        )}
        {!connected && <p className="error">연결이 끊겼습니다. 다시 연결하는 중…</p>}
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button onClick={leave}>나가기</button>
        </div>
      </div>
    );
  }

  // ───────── 대국 ─────────
  const myColor = me.color as Stone;
  const myTurn = view.status === 'playing' && game.turn === myColor;
  const names: Record<Stone, string> = {
    [myColor]: `${me.name} (나)`,
    [opponent.color as Stone]: opponent.name,
  } as Record<Stone, string>;

  let status: string;
  if (result) status = resultText(result, names);
  else if (myTurn) status = '내 차례입니다';
  else status = `${opponent.name}님의 차례`;

  const play = (p: Point) => {
    socket.emit('game:move', p, (res) => setError(res.ok ? '' : res.error));
  };
  const resign = () => {
    if (confirm('기권하시겠습니까?')) socket.emit('game:resign');
  };

  return (
    <div className="game">
      <PlayerBar
        game={game}
        players={{
          [myColor]: { name: names[myColor], connected: me.connected && connected },
          [opponent.color as Stone]: { name: opponent.name, connected: opponent.connected },
        } as Record<Stone, { name: string; connected: boolean }>}
      />
      <p className={`status${result ? ' done' : myTurn ? ' mine' : ''}`}>{status}</p>
      {!opponent.connected && !result && (
        <p className="warn-text">
          상대의 연결이 끊겼습니다. {RECONNECT_GRACE_MS / 1000}초 안에 돌아오지 않으면 승리합니다.
        </p>
      )}
      {!connected && <p className="error">연결이 끊겼습니다. 다시 연결하는 중…</p>}
      <Board
        board={game.board}
        lastMove={game.moves.at(-1)}
        winLine={result?.reason === 'five' ? result.line : []}
        previewStone={myTurn && connected ? myColor : null}
        forbidden={forbidden}
        onPlay={myTurn && connected ? play : undefined}
      />
      {error && <p className="error">{error}</p>}
      <div className="actions">
        {view.status === 'playing' && <button onClick={resign}>기권</button>}
        {view.status === 'finished' && (
          <button className="primary" disabled={view.rematch.me} onClick={() => socket.emit('game:rematch')}>
            {view.rematch.me ? '상대를 기다리는 중…' : view.rematch.opponent ? '재대국 수락' : '재대국'}
          </button>
        )}
        <button onClick={leave}>나가기</button>
      </div>
      {view.status === 'finished' && view.rematch.opponent && !view.rematch.me && (
        <p className="hint">상대가 재대국을 원합니다. 재대국하면 흑백이 바뀝니다.</p>
      )}
      <p className="hint">
        방 코드 {view.code} · {RULES[view.ruleId].name}
      </p>
    </div>
  );
}

function WaitingPanel({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/?room=${code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt('아래 링크를 복사해 친구에게 보내세요.', link);
    }
  };

  return (
    <section className="panel waiting">
      <h2>상대를 기다리는 중…</h2>
      <p className="hint">친구에게 방 코드나 초대 링크를 보내세요.</p>
      <div className="room-code">{code}</div>
      <button className="primary" onClick={copy}>
        {copied ? '복사했습니다!' : '초대 링크 복사'}
      </button>
      <div className="spinner" aria-hidden />
    </section>
  );
}
