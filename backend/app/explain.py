"""Explain a detected change. The LLM is optional and never sees more than the cited spans.

Provider is any OpenAI-compatible endpoint (Ollama, Groq, Gemini, OpenRouter,
DeepSeek), set with:
    ELLE_LLM_BASE_URL   e.g. http://localhost:11434/v1  (Ollama)
    ELLE_LLM_API_KEY    any string for Ollama
    ELLE_LLM_MODEL      e.g. qwen2.5:7b
Without them Elle uses deterministic rules. Every LLM answer is checked against
the spans (numbers and quotes must appear in the evidence); a failed check
falls back to rules, so the explanation never invents facts.
"""
from __future__ import annotations

import os
import re

_MODALS = {
    ("shall", "may"): "Obligation softened: “shall” became “may”, so this is now optional.",
    ("must", "may"): "Obligation softened: “must” became “may”, so this is now optional.",
    ("may", "shall"): "Obligation strengthened: “may” became “shall”, so this is now required.",
    ("may", "must"): "Obligation strengthened: “may” became “must”, so this is now required.",
    ("shall", "shall not"): "Obligation reversed: “shall” became “shall not”.",
}
_MONEY = re.compile(r"[$€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:million|billion|k))?", re.I)
_DURATION = re.compile(r"(?:[a-z\-]+\s)?\(?\d+\)?\s(?:business\s)?(?:days?|weeks?|months?|years?|hours?)", re.I)
_DATE = re.compile(r"(?:January|February|March|April|May|June|July|August|September|October|November|December)\s\d{1,2},\s\d{4}")
_PERCENT = re.compile(r"\d+(?:\.\d+)?\s?%")


def _short(s: str, n: int = 90) -> str:
    s = " ".join(s.split()).strip('"“” ')
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def _first(p: re.Pattern, s: str) -> str | None:
    m = p.search(s)
    return m.group(0) if m else None


def rule_explanation(kind: str, before: str, after: str, ctx_before: str, ctx_after: str, meta: dict) -> str:
    if kind == "added":
        return f"New clause “{meta.get('title', '')}” appears only in v2. Not found in v1."
    if kind == "removed":
        return f"Clause “{meta.get('title', '')}” is in v1 but was not found in v2."
    if kind == "moved":
        if meta.get("from") == meta.get("to"):
            return (f"Clause “{meta.get('title', '')}” (§{meta.get('from')}) kept its number but now sits elsewhere "
                    "in the document; its wording is compared separately.")
        return f"Clause “{meta.get('title', '')}” moved from position {meta.get('from')} to {meta.get('to')}; its wording is compared separately."
    if kind == "unclear":
        pct = round(100 * meta.get("similarity", 0))
        return (f"This clause changed, but it’s unclear how: the two versions share only {pct}% of their wording, "
                "so Elle won’t summarise the difference. Read both spans.")

    b, a = before.strip().lower(), after.strip().lower()
    if (b, a) in _MODALS:
        return _MODALS[(b, a)]
    ren = meta.get("renumbered") or {}
    if b in ren and ren[b] == a and re.search(r"Section\s*$", ctx_before[: max(0, ctx_before.find(before))] if before in ctx_before else ""):
        return f"Cross-reference updated from Section {before} to Section {after} to follow the renumbering."
    for label, pat in (("Amount", _MONEY), ("Date", _DATE), ("Period", _DURATION), ("Rate", _PERCENT)):
        xs = [x for x in pat.findall(ctx_before) if x not in pat.findall(ctx_after)]
        ys = [y for y in pat.findall(ctx_after) if y not in pat.findall(ctx_before)]
        if xs and ys:
            return f"{label} changed from {xs[0].strip()} to {ys[0].strip()}."
    if not before.strip():
        return f"Added: “{_short(after)}”."
    if not after.strip():
        return f"Removed: “{_short(before)}”."
    return f"Replaced “{_short(before, 60)}” with “{_short(after, 60)}”."


def provider_name() -> str:
    model = os.getenv("ELLE_LLM_MODEL")
    return model if (model and os.getenv("ELLE_LLM_BASE_URL")) else "rules"


def _supported(expl: str, evidence: str) -> bool:
    """Cheap span-support check: every number and quoted phrase must occur in the evidence."""
    ev = evidence.lower()
    for n in re.findall(r"\d[\d,.]*", expl):
        if n.strip(".,") not in ev:
            return False
    for q in re.findall(r"[“\"]([^”\"]{3,})[”\"]", expl):
        if q.lower() not in ev:
            return False
    return True


def llm_explanation(before_sent: str, after_sent: str, title: str) -> str | None:
    if provider_name() == "rules":
        return None
    try:
        from openai import OpenAI

        client = OpenAI(base_url=os.environ["ELLE_LLM_BASE_URL"], api_key=os.getenv("ELLE_LLM_API_KEY", "none"), timeout=20)
        msg = client.chat.completions.create(
            model=os.environ["ELLE_LLM_MODEL"],
            temperature=0,
            max_tokens=120,
            messages=[
                {"role": "system", "content": (
                    "You explain one change between two versions of a contract clause. "
                    "Use only the text given. One sentence, plain English, no legal advice. "
                    "If the change's effect is not clear from the text, reply exactly: UNCLEAR")},
                {"role": "user", "content": f"Clause: {title}\nV1: {before_sent}\nV2: {after_sent}"},
            ],
        )
        out = (msg.choices[0].message.content or "").strip()
    except Exception:
        return None
    if not out or out.upper().startswith("UNCLEAR"):
        return None
    return out if _supported(out, before_sent + " " + after_sent + " " + title) else None
