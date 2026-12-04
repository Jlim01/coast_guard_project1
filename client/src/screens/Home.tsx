import { useState } from 'react';
import { DEFAULT_RULE, RULES } from '@omok/shared';
import type { RuleId, Stone } from '@omok/shared';
import type { Screen } from '../App';

const RULE_OPTIONS = (Object.keys(RULES) as RuleId[]).map((id) => ({ id, ...RULES[id] }));

export function Home({ onStart }: { onStart: (s: Screen) => void }) {
  const [ruleId, setRuleId] = useState<RuleId>(DEFAULT_RULE);
  const [humanColor, setHumanColor] = useState<Stone>('black');

  return (
    <div className="home">
      <section className="panel">
        <h2>규칙</h2>
        <div className="options">
          {RULE_OPTIONS.map((r) => (
            <label key={r.id} className="option">
              <input type="radio" name="rule" checked={r.id === ruleId} onChange={() => setRuleId(r.id)} />
              <span>
                <strong>{r.name}</strong>
                <small>{r.description}</small>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="panel modes">
        <button className="mode" onClick={() => onStart({ name: 'local', ruleId })}>
          <strong>둘이서 두기</strong>
          <small>한 화면에서 번갈아 둡니다</small>
        </button>

        <div className="mode ai">
          <button onClick={() => onStart({ name: 'ai', ruleId, humanColor })}>
            <strong>AI와 대결</strong>
            <small>{humanColor === 'black' ? '내가 흑(선공)' : '내가 백(후공)'}</small>
          </button>
          <div className="segmented" role="group" aria-label="내 돌 색">
            {(['black', 'white'] as const).map((c) => (
              <button key={c} className={c === humanColor ? 'on' : ''} onClick={() => setHumanColor(c)}>
                <span className={`stone-icon ${c}`} /> {c === 'black' ? '흑' : '백'}
              </button>
            ))}
          </div>
        </div>

        <button className="mode" onClick={() => onStart({ name: 'online', ruleId, inviteCode: '' })}>
          <strong>온라인 대전</strong>
          <small>방 코드로 친구와 대결합니다</small>
        </button>
      </section>
    </div>
  );
}
