import { useState } from 'react';
import { DEFAULT_RULE, normalizeRoomCode } from '@omok/shared';
import type { RuleId, Stone } from '@omok/shared';
import { Home } from './screens/Home';
import { LocalGame } from './screens/LocalGame';
import { OnlineScreen } from './screens/OnlineScreen';

export type Screen =
  | { name: 'home' }
  | { name: 'local'; ruleId: RuleId }
  | { name: 'ai'; ruleId: RuleId; humanColor: Stone }
  | { name: 'online'; ruleId: RuleId; inviteCode: string };

/** 초대 링크(?room=CODE)로 들어오면 바로 온라인 화면을 연다 */
function initialScreen(): Screen {
  const code = normalizeRoomCode(new URLSearchParams(location.search).get('room'));
  return code ? { name: 'online', ruleId: DEFAULT_RULE, inviteCode: code } : { name: 'home' };
}

export function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const home = () => setScreen({ name: 'home' });

  return (
    <main className="app">
      <h1 className="title" onClick={home}>
        오목
      </h1>
      {screen.name === 'home' && <Home onStart={setScreen} />}
      {screen.name === 'local' && <LocalGame ruleId={screen.ruleId} aiColor={null} onExit={home} />}
      {screen.name === 'ai' && (
        <LocalGame
          ruleId={screen.ruleId}
          aiColor={screen.humanColor === 'black' ? 'white' : 'black'}
          onExit={home}
        />
      )}
      {screen.name === 'online' && (
        <OnlineScreen ruleId={screen.ruleId} inviteCode={screen.inviteCode} onExit={home} />
      )}
    </main>
  );
}
