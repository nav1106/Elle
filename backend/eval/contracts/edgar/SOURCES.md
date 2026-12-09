# Real EDGAR pairs

Original agreements and their amended-and-restated versions, as filed on SEC EDGAR (public filings).
Converted from the filed HTML to plain text by a simple tag-stripper; otherwise unmodified.

- `hoku_supply`: Hoku Scientific / supply agreement. v1 https://www.sec.gov/Archives/edgar/data/1178336/000114420409004958/v138399_ex10-87.htm · v2 https://www.sec.gov/Archives/edgar/data/1178336/000114420409032598/ex10-97.htm
- `fhlb_services`: Federal Home Loan Bank of Atlanta / services agreement. v1 https://www.sec.gov/Archives/edgar/data/1331465/000119312507180530/dex103.htm · v2 https://www.sec.gov/Archives/edgar/data/1331465/000119312509067892/dex108.htm
- `tactical_agency`: Tactical Diversified Futures Fund / agency agreement. v1 https://www.sec.gov/Archives/edgar/data/1209709/000095012309062853/y02403exv10w12.htm · v2 https://www.sec.gov/Archives/edgar/data/1209709/000089914010000601/t080210c.htm

Labels live in `eval/cases/edgar/<name>.json`. They were written by hand from an independent word diff,
not from Elle's output. Cosmetic differences (filing headers, page footers, converter spacing, signature
layout, typos) are marked `optional`: reporting them is neither a miss nor a false find.

Candidates set aside:

- `jackson_marketing` (Jackson Hewitt): v2 is an addendum to a different agreement, not a restatement of v1.
- `mdco_distribution` (The Medicines Company): two separate amendments (2nd and 8th) to one agreement, not versions of one document.
- `emergent_marketing` (Emergent BioSolutions): a real restatement, but the filer converted every curly quote to a straight one and reflowed the definitions, so about 4,600 changed words are mostly noise. Worth labelling later as a stress test.
