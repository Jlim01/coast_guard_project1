import { freestyle } from './freestyle';
import { renju } from './renju';
import type { Rule } from './rule';

export type { MoveCheck, Rule } from './rule';
export { renjuForbidden } from './renju';
export type { ForbiddenKind } from './renju';

/** 새 규칙은 Rule을 구현해 여기에 등록하면 로컬·AI·온라인 모드 모두에 적용된다. */
export const RULES = {
  freestyle,
  renju,
} satisfies Record<string, Rule>;

export type RuleId = keyof typeof RULES;

export const DEFAULT_RULE: RuleId = 'freestyle';

export function isRuleId(value: unknown): value is RuleId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(RULES, value);
}

export function getRule(id: RuleId): Rule {
  return RULES[id];
}
