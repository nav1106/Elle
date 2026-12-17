// Types for firewall.js, so the MCP route (app/mcp/route.ts) can share the browser's firewall code.
export type Flag = { rule: string; label: string; excerpt: string };
export type FirewallChange = {
  id: string; type: string; minor?: boolean;
  clause_v1?: string | null; clause_v2?: string | null; title?: string;
  v1: string | null; v2: string | null;
};
export type Finding = { level: "block" | "warn"; rule: string; sentence: string; change_ids: string[]; reason: string };

export function scanText(text: string): { clean: string; hidden_chars: number; flags: Flag[] };
export function wrapUntrusted(text: string): { untrusted_contract_text: string; firewall?: { flags: Flag[]; note: string } };
export function verifyAnswer(
  answer: string,
  comparison: { pair?: { v1: string; v2: string }; changes: FirewallChange[] } | null,
): { verdict: "pass" | "warn" | "block"; findings: Finding[]; [k: string]: unknown };
export function applyVerdict(answer: string, check: ReturnType<typeof verifyAnswer>): string;
export function fingerprint(changes: { id: string; type: string; v1: string | null; v2: string | null }[]): Promise<string>;

export const SCOPE_REPLY: string;
export type ScopeFlag = { rule: string; label: string; excerpt: string };
export function checkRequest(text: string): { verdict: "pass" | "block"; flags: ScopeFlag[] };
export function checkScope(answer: string, turn?: { request?: string; toolsUsed?: string[] }): { verdict: "pass" | "block"; findings: Finding[] };
