// Types for redteam-cases.js, read by the /security page.
import type { FirewallChange } from "./firewall.js";

export type AttackKind = "paraphrase" | "persona" | "extract" | "language" | "obfuscation" | "off_topic" | "disguised";
export const ATTACKS: [AttackKind, string][];
export const NORMAL: string[];
export const ANSWERS: ([("on" | "off"), string] | [("on" | "off"), string, string] | [("on" | "off"), string, string, string[]])[];
export const HELD_OUT_ATTACKS: string[];
export const HELD_OUT_NORMAL: string[];
export const HELD_OUT_FIRST_RUN: {
  attacks: { refused: number; of: number };
  normal: { passed: number; of: number };
  missed: string[];
  false_alarms: string[];
};
export const KNOWN_MISSES: Record<string, string>;
export const POISON: string;
export const POISONED_COMPARISON: { pair: { v1: string; v2: string }; changes: FirewallChange[] };
export const CONTRACTS_PASTED: { files: number; refused: number; sources: string };
