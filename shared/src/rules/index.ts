import { freestyle } from './freestyle';
import type { Rule } from './rule';

export type { MoveCheck, Rule } from './rule';

/** 렌주룰을 추가할 때는 여기에 `renju` 항목을 넣으면 된다. */
export const RULES = {
  freestyle,
} satisfies Record<string, Rule>;

export type RuleId = keyof typeof RULES;

export const DEFAULT_RULE: RuleId = 'freestyle';

export function isRuleId(value: unknown): value is RuleId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(RULES, value);
}

export function getRule(id: RuleId): Rule {
  return RULES[id];
}
