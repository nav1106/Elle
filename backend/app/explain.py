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


# a bare clause number or list marker: "2.1", "3.", "a)", "(iv)"; empty counts (added or dropped)
_MARKER = re.compile(r"(?:\(?\d+(?:\.\d+)*[.)]?|\(?[a-z]{1,4}[.)]|\([a-z]{1,4}\))?")


_PAGE_NUMBER = re.compile(r"(?:page\s*)?\d{1,4}(?:\s*(?:of|/)\s*\d{1,4})?|-\s*(?:\d{1,4}|[ivxlc]{1,5})\s*-|\[\d{1,4}\]", re.I)


def rule_explanation(kind: str, before: str, after: str, ctx_before: str, ctx_after: str, meta: dict) -> str:
    if kind == "added":
        return f"New clause “{meta.get('title', '')}” appears only in v2. Not found in v1."
    if kind == "removed":
        return f"Clause “{meta.get('title', '')}” is in v1 but was not found in v2."
    if kind == "moved" and meta.get("passage"):
        def name(k):
            return "the preamble" if k == "preamble" else f"§{k}"
        where = (f"within {name(meta.get('from'))}" if meta.get("from") == meta.get("to")
                 else f"from {name(meta.get('from'))} to {name(meta.get('to'))}")
        return f"This passage moved {where}; any edits made to it are listed separately."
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
    region = meta.get("region")
    if region and meta.get("numbering"):
        cut = f"§{', §'.join(region['v1'])} became §{', §'.join(region['v2'])}"
        if not b:
            return f"Numbering changed: “{after.strip()}” was added as a clause number ({cut})."
        if not a:
            return f"Numbering changed: clause number “{before.strip()}” was dropped ({cut})."
        return f"Numbering changed: “{before.strip()}” is now “{after.strip()}” ({cut})."
    if not b or not a:
        lone = (before or after).strip()
        ctx = ctx_before if b else ctx_after
        if (_PAGE_NUMBER.fullmatch(lone)
                and re.search(r"(?:^|\n)[ \t]*" + re.escape(lone) + r"[ \t]*(?:\n|$)", ctx)):
            # a page number left in the text by the source document: layout, not wording
            return f"Page number “{lone}” {'removed' if b else 'added'}: page layout, not contract text."
    if (b, a) in _MODALS:
        return _MODALS[(b, a)]
    ren = meta.get("renumbered") or {}
    if b in ren and ren[b] == a and re.search(r"Section\s*$", ctx_before[: max(0, ctx_before.find(before))] if before in ctx_before else ""):
        return f"Cross-reference updated from Section {before} to Section {after} to follow the renumbering."
    # a value can only have *changed* when the edit replaced text: a pure addition or deletion
    # (e.g. a table row dropped) must not pair an amount it removed with an unrelated one nearby
    for label, pat in (("Amount", _MONEY), ("Date", _DATE), ("Period", _DURATION), ("Rate", _PERCENT)):
        if not b or not a:
            break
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


_STOP = {"the", "and", "for", "that", "this", "with", "any", "such", "its", "per", "are", "was", "has", "have",
         "from", "into", "will", "each", "other", "all", "under", "upon", "which", "their", "than"}


_NUMBER_WORDS = {w: i for i, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
    "seventeen eighteen nineteen twenty".split())} | {"thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
                                                    "seventy": 70, "eighty": 80, "ninety": 90, "hundred": 100}


def _squash(s: str) -> str:
    """Lower-case, straight quotes, no whitespace: converter spacing like “ Agreement ” must not fail a quote."""
    return re.sub(r"\s+", "", s.lower().replace("“", '"').replace("”", '"').replace("’", "'"))


def _words(s: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9][a-z0-9.,%$'-]*", s.lower()) if (len(w) >= 3 or w.isdigit()) and w not in _STOP}


def _supported(expl: str, evidence: str, before: str = "", after: str = "") -> bool:
    """Span-support check: every number and quoted phrase must occur in the evidence, and the answer
    must name at least one word of the edit itself, so it cannot describe a different change."""
    ev = _squash(evidence + " " + " ".join(str(_NUMBER_WORDS[w]) for w in re.findall(r"[a-z]+", evidence.lower())
                                          if w in _NUMBER_WORDS))
    # whole numbers only: "0" must not pass because the evidence says "16.0"
    nums = {n.replace(",", "") for n in re.findall(r"\d[\d,.]*\d|\d", evidence)}
    nums |= {str(_NUMBER_WORDS[w]) for w in re.findall(r"[a-z]+", evidence.lower()) if w in _NUMBER_WORDS}
    for n in re.findall(r"\d[\d,.]*\d|\d", expl):
        if n.replace(",", "") not in nums:
            return False
    for q in re.findall(r"[“\"]([^”\"]{3,})[”\"]", expl):
        if _squash(q) not in ev:
            return False
    if before or after:
        edit = {w.strip(".,") for w in _words(before) | _words(after)}
        said = {w.strip(".,") for w in _words(expl)}
        # numbers written as words in the contract ("thirty (30) days") still match on the digits
        if edit and not edit & said:
            return False
    return True


def llm_explanation(before: str, after: str, before_sent: str, after_sent: str, title: str) -> tuple[str | None, str, str]:
    """Explain one edit. `before`/`after` are the exact changed words; the sentences are context only.
    Returns (text, status, raw model output). status: accepted, unsupported (failed the span check),
    unclear (the model declined), error (no answer, e.g. timeout), skipped (rules are better), off (no provider)."""
    if provider_name() == "rules":
        return None, "off", ""
    def bare(s: str) -> bool:  # empty, or a lone number such as a page footer ("11", "- 5 -")
        return not re.search(r"[A-Za-z]", s) and len(s.strip()) <= 12

    if not before.strip() or not after.strip() or (bare(before) != bare(after) and len((before + " " + after).split()) > 4):
        # pure additions/removals, or text swapped for a bare page number: the rules quote them
        # exactly; a model tends to invent what they replaced
        return None, "skipped", ""
    try:
        from openai import OpenAI

        client = OpenAI(base_url=os.environ["ELLE_LLM_BASE_URL"], api_key=os.getenv("ELLE_LLM_API_KEY", "none"),
                        timeout=float(os.getenv("ELLE_LLM_TIMEOUT", "20")), max_retries=0)
        msg = client.chat.completions.create(
            model=os.environ["ELLE_LLM_MODEL"],
            temperature=0,
            max_tokens=120,
            messages=[
                {"role": "system", "content": (
                    "You explain ONE edit between two versions of a contract. You are given the exact words "
                    "that were replaced, and the full sentences only as context. In one plain-English sentence, "
                    "say what the edit changes, naming the thing it applies to and the old and new wording or "
                    "values. State only what the text says: do not describe consequences, intentions or "
                    "implications, do not calculate differences between dates or amounts, and do not mention "
                    "anything else in the sentences. No legal advice. If you cannot tell what the edit "
                    "applies to, reply exactly: UNCLEAR")},
                {"role": "user", "content": (
                    f"Clause: {title}\n"
                    f"Edit: \"{' '.join(before.split())}\" was replaced by \"{' '.join(after.split())}\"\n"
                    f"Sentence before: {' '.join(before_sent.split())}\n"
                    f"Sentence after: {' '.join(after_sent.split())}")},
            ],
        )
        out = (msg.choices[0].message.content or "").strip()
    except Exception as e:
        return None, "error", type(e).__name__
    if not out:
        return None, "error", ""
    if out.upper().startswith("UNCLEAR"):
        return None, "unclear", out
    if not _supported(out, before_sent + " " + after_sent + " " + title, before, after):
        return None, "unsupported", out
    return out, "accepted", out
