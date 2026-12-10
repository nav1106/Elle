"""Turn an uploaded file into plain text.

TXT/MD are read directly. PDF goes through pdfium (app/layout.py), which also
records where every character sits on its page so citations can be drawn on the
original; pypdf is the fallback. DOCX uses Docling if installed, else python-docx.
Docling is not used for PDF: its text would no longer line up with the page boxes.
"""
from __future__ import annotations

import io
import re

SUPPORTED = {".txt", ".md", ".pdf", ".docx"}


class ParseError(Exception):
    """Raised when a file cannot be turned into usable text."""


def _ext(name: str) -> str:
    m = re.search(r"(\.[A-Za-z0-9]+)$", name or "")
    return m.group(1).lower() if m else ""


def is_supported(name: str) -> bool:
    return _ext(name) in SUPPORTED


_INVISIBLE = re.compile(r"[​-‍⁠﻿­]")  # zero-width spaces/joiners, BOM, soft hyphen


def normalize(text: str) -> str:
    text = _INVISIBLE.sub("", text)  # never real text, but they make identical words differ
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace(" ", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _try_docling(data: bytes, ext: str) -> str | None:
    try:  # optional heavy dependency
        from docling.document_converter import DocumentConverter  # type: ignore
        from docling.datamodel.base_models import DocumentStream  # type: ignore
    except Exception:
        return None
    try:
        stream = DocumentStream(name=f"upload{ext}", stream=io.BytesIO(data))
        result = DocumentConverter().convert(stream)
        return result.document.export_to_markdown()
    except Exception:
        return None


def extract_text(name: str, data: bytes) -> str:
    return extract(name, data)[0]


def extract(name: str, data: bytes):
    """Text plus, for PDFs, a Layout mapping each character to its page box (else None)."""
    ext = _ext(name)
    if ext not in SUPPORTED:
        raise ValueError(ext or "unknown")

    if ext in {".txt", ".md"}:
        for enc in ("utf-8", "utf-16", "latin-1"):
            try:
                return normalize(data.decode(enc)), None
            except UnicodeDecodeError:
                continue
        raise ParseError("Could not decode the text file.")

    if ext == ".pdf":
        text, layout = "", None
        try:
            from .layout import read_pdf

            text, layout = read_pdf(data)
        except ImportError:
            pass
        except Exception as exc:  # corrupt or encrypted
            raise ParseError(f"Could not read the PDF ({exc.__class__.__name__}).") from exc
        if layout is None:
            try:
                from pypdf import PdfReader

                reader = PdfReader(io.BytesIO(data))
                text = normalize("\n\n".join(p.extract_text() or "" for p in reader.pages))
            except Exception as exc:
                raise ParseError(f"Could not read the PDF ({exc.__class__.__name__}).") from exc
        if not text:
            raise ParseError("The PDF has no extractable text. It may be a scan; OCR is not supported yet.")
        return text, layout

    if ext == ".docx":
        docling = _try_docling(data, ext)
        if docling:
            return normalize(docling), None
        try:
            import docx  # python-docx

            d = docx.Document(io.BytesIO(data))
            paras = [p.text for p in d.paragraphs]
        except Exception as exc:
            raise ParseError(f"Could not read the Word file ({exc.__class__.__name__}).") from exc
        return normalize("\n\n".join(paras)), None

    raise ValueError(ext)
