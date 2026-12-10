"""Build a synthetic PDF pair whose price table runs across pages.

    python -m eval.make_pdf_tables      (from backend/, needs Microsoft Edge or Chrome)

Pages are laid out by hand so every page has a running header, a "Page n of N"
footer, and the table repeats its column header row on each page it continues
onto: the artifacts real contract PDFs have. v2 adds a paragraph early on, which
moves every page break, then edits two table rows and one sentence. A correct
comparison reports exactly those four edits and nothing from the page furniture.
"""
from __future__ import annotations

import html
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

OUT = Path(__file__).resolve().parent / "contracts" / "pdf"
LINES_PER_PAGE = 40  # body lines that fit between header and footer (a table row counts 1.25)
CHARS_PER_LINE = 95

INTRO = [
    ("h", "MASTER SUPPLY AGREEMENT (SYNTHETIC TEST DOCUMENT)"),
    ("p", "This Master Supply Agreement is made between Larkspur Components Ltd. (\"Supplier\") and Ferrow Instruments Inc. (\"Buyer\")."),
    ("h", "1. Definitions"),
    ("p", "\"Products\" means the components listed in Schedule A. \"Order\" means a purchase order issued by Buyer under this Agreement. \"Delivery Point\" means Buyer's receiving dock at its Leeds facility."),
    ("h", "2. Orders"),
    ("p", "Buyer may issue Orders at any time during the Term. Supplier shall accept or reject each Order within five (5) business days of receipt; an Order not rejected in that period is deemed accepted."),
]
EXTRA = ("p", "Each Order shall state the Products, quantities, requested delivery dates and the Delivery Point. Supplier shall confirm the delivery date in writing when it accepts the Order, and may propose an alternative date where the requested date cannot be met.")
MIDDLE = [
    ("h", "3. Delivery"),
    ("p", "Supplier shall deliver Products DAP the Delivery Point (Incoterms 2020). Title and risk pass to Buyer on delivery. Supplier shall pack Products to prevent damage in transit and label every carton with the Order number."),
    ("h", "4. Inspection"),
    ("p", "Buyer may inspect Products within ten (10) business days of delivery and reject any Product that does not conform to its specification. Supplier shall replace rejected Products at its own cost within fifteen (15) business days."),
    ("p", "Acceptance of Products does not waive any warranty claim. Buyer's payment for Products is not acceptance of non-conforming Products, and Buyer may reject latent defects discovered after inspection when they could not reasonably have been found earlier."),
    ("h", "5. Prices"),
    ("p", "Prices for the Products are set out in Schedule A below and are fixed for the first twelve (12) months of the Term. Thereafter Supplier may adjust prices once per year on sixty (60) days' written notice."),
    ("h", "Schedule A - Products and Prices"),
]
HEAD = ("Item", "Description", "Unit price", "Min. order")
ROWS = [(f"A-{100 + i}", d, f"${p:,.2f}", f"{q:,}") for i, (d, p, q) in enumerate([
    ("Steel bracket, 40 mm", 1.20, 500), ("Steel bracket, 60 mm", 1.45, 500), ("Aluminium housing, small", 6.80, 200),
    ("Aluminium housing, large", 9.25, 200), ("Gasket kit, nitrile", 0.95, 1000), ("Gasket kit, silicone", 1.60, 1000),
    ("Hex bolt M6 x 20", 0.08, 5000), ("Hex bolt M8 x 30", 0.12, 5000), ("Lock washer M6", 0.02, 10000),
    ("Lock washer M8", 0.03, 10000), ("Cable gland PG9", 0.74, 1000), ("Cable gland PG13", 0.88, 1000),
    ("Terminal block 4-way", 2.10, 300), ("Terminal block 8-way", 3.40, 300), ("DIN rail 35 mm, 1 m", 4.15, 100),
    ("Panel hinge, stainless", 3.95, 200), ("Panel latch, quarter turn", 2.65, 200), ("Cover plate, blank", 1.10, 500),
    ("Cover plate, vented", 1.35, 500), ("Mounting foot, rubber", 0.55, 2000), ("Spacer 10 mm, nylon", 0.06, 5000),
    ("Spacer 20 mm, nylon", 0.07, 5000), ("Cable tie 200 mm", 0.01, 20000), ("Cable tie 300 mm", 0.02, 20000),
    ("Label sheet, polyester", 0.42, 1000), ("Earth stud M6", 0.31, 2000), ("Earth strap 150 mm", 0.94, 1000),
    ("Fuse holder, panel", 1.75, 500), ("Fuse 2 A, slow blow", 0.19, 5000), ("Fuse 5 A, slow blow", 0.19, 5000),
    ("Indicator lamp, green", 2.30, 300), ("Indicator lamp, red", 2.30, 300), ("Push button, momentary", 3.60, 300),
    ("Rotary switch, 3-position", 7.90, 100), ("Enclosure seal strip, 1 m", 0.85, 1000), ("Filter mat, G3", 1.25, 500),
    ("Fan guard 80 mm", 0.66, 1000), ("Fan 80 mm, 24 V", 6.40, 200), ("Thermostat, panel", 11.50, 100),
    ("Heater 50 W, panel", 18.75, 50), ("Door switch, magnetic", 4.85, 200), ("Handle, pull, 120 mm", 2.20, 300),
    ("Blanking grommet 20 mm", 0.09, 5000), ("Blanking grommet 25 mm", 0.11, 5000), ("Breather vent M12", 1.95, 500),
])]
END = [
    ("p", "Prices exclude VAT and any other sales tax, which Buyer shall pay at the rate in force on the date of invoice. Supplier shall invoice each delivery separately and Buyer shall pay undisputed invoices within thirty (30) days of receipt."),
    ("h", "6. Warranty"),
    ("p", "Supplier warrants that Products will conform to their specifications and be free from defects in materials and workmanship for eighteen (18) months from delivery. This warranty survives inspection, acceptance and payment."),
    ("h", "7. Term"),
    ("p", "This Agreement starts on the date it is signed by both parties and continues for three (3) years. Either party may end it on ninety (90) days' written notice to the other party."),
]


def _lines(block) -> int:
    kind, body = block[0], block[1]
    if kind in ("row", "thead"):
        return 1.25
    return 2 if kind == "h" else -(-len(body) // CHARS_PER_LINE) + 1


def _version(v2: bool):
    rows = list(ROWS)
    end = [list(b) for b in END]
    if v2:
        rows[27] = (rows[27][0], rows[27][1], "$1.95", rows[27][3])       # price change after the break
        del rows[33]                                                      # a row removed
        end[2][1] = end[2][1].replace("eighteen (18) months", "twenty-four (24) months")
    blocks = INTRO + ([EXTRA] if v2 else []) + MIDDLE + [("row", r) for r in rows] + [tuple(b) for b in end]
    return blocks


def _paginate(blocks):
    pages, cur, used, in_table = [], [], 0, False
    for b in blocks:
        n = _lines(b)
        if used + n > LINES_PER_PAGE:
            pages.append(cur)
            cur, used = [], 0
            if b[0] == "row":  # the table continues: repeat its header row
                cur.append(("thead", HEAD))
                used += 1.25
        if b[0] == "row" and not in_table:
            cur.append(("thead", HEAD))
            used += 1.25
        in_table = b[0] == "row"
        cur.append(b)
        used += n
    pages.append(cur)
    return pages


def _html(pages) -> str:
    css = """
    @page { size: Letter; margin: 0 }
    body { margin: 0; font: 11pt/1.35 'Times New Roman', serif; }
    .page { width: 8.5in; height: 11in; box-sizing: border-box; padding: 0.6in 0.9in; position: relative; page-break-after: always; overflow: hidden; }
    .run { font-size: 8.5pt; color: #444; border-bottom: 0.5pt solid #999; margin-bottom: 14pt; }
    .foot { position: absolute; bottom: 0.5in; left: 0; right: 0; text-align: center; font-size: 9pt; }
    h2 { font-size: 11pt; margin: 8pt 0 4pt; }
    p { margin: 0 0 6pt; text-align: justify; }
    table { border-collapse: collapse; width: 100%; font-size: 10pt; }
    td, th { border: 0.5pt solid #777; padding: 1.5pt 5pt; text-align: left; }
    th { background: #eee; }
    """
    out = [f"<!doctype html><meta charset=utf-8><style>{css}</style>"]
    total = len(pages)
    for i, page in enumerate(pages, 1):
        out.append('<div class="page"><div class="run">Larkspur / Ferrow - Master Supply Agreement - Confidential</div>')
        table = []
        def flush():
            if table:
                out.append("<table>" + "".join(table) + "</table>")
                table.clear()
        for kind, body in page:
            if kind == "thead":
                table.append("<tr>" + "".join(f"<th>{html.escape(c)}</th>" for c in body) + "</tr>")
            elif kind == "row":
                table.append("<tr>" + "".join(f"<td>{html.escape(c)}</td>" for c in body) + "</tr>")
            else:
                flush()
                tag = "h2" if kind == "h" else "p"
                out.append(f"<{tag}>{html.escape(body)}</{tag}>")
        flush()
        out.append(f'<div class="foot">Page {i} of {total}</div></div>')
    return "\n".join(out)


def _browser() -> str:
    for p in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe",
              shutil.which("chromium") or "", shutil.which("google-chrome") or ""):
        if p and os.path.exists(p):
            return p
    raise SystemExit("Needs Microsoft Edge or Chrome to print the PDFs.")


def main() -> None:
    exe = _browser()
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:  # Edge may hold its profile lock
        for v2 in (False, True):
            name = f"pricing_{'v2' if v2 else 'v1'}"
            src = Path(tmp) / f"{name}.html"
            src.write_text(_html(_paginate(_version(v2))), "utf-8")
            dst = OUT / f"{name}.pdf"
            subprocess.run([exe, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                            f"--user-data-dir={Path(tmp) / 'profile'}",
                            f"--print-to-pdf={dst}", src.as_uri()], check=True, capture_output=True, timeout=120)
            print(dst)


if __name__ == "__main__":
    main()
