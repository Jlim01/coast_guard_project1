import { useState } from 'react';
import { DEFAULT_RULE, RULES } from '@omok/shared';
import type { RuleId, Stone } from '@omok/shared';
import type { Screen } from '../App';

interface RuleOption {
  id: RuleId | 'renju';
  name: string;
  description: string;
  ready: boolean;
}

const RULE_OPTIONS: RuleOption[] = [
  ...Object.entries(RULES).map(([id, r]) => ({ id: id as RuleId, name: r.name, description: r.description, ready: true })),
  { id: 'renju', name: '렌주룰', description: '흑의 33·44·장목 금지 (준비 중)', ready: false },
];

export function Home({ onStart }: { onStart: (s: Screen) => void }) {
  const [ruleId, setRuleId] = useState<RuleId>(DEFAULT_RULE);
  const [humanColor, setHumanColor] = useState<Stone>('black');

  return (
    <div className="home">
      <section className="panel">
        <h2>규칙</h2>
        <div className="options">
          {RULE_OPTIONS.map((r) => (
            <label key={r.id} className={`option${r.ready ? '' : ' disabled'}`}>
              <input
                type="radio"
                name="rule"
                disabled={!r.ready}
                checked={r.id === ruleId}
                onChange={() => r.ready && setRuleId(r.id as RuleId)}
              />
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
