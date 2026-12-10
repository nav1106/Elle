# Real EDGAR pairs

Original agreements and their amended-and-restated versions, as filed on SEC EDGAR (public filings).
Converted from the filed HTML to plain text by a simple tag-stripper; otherwise unmodified.

- `hoku_supply`: Hoku Scientific / supply agreement. v1 https://www.sec.gov/Archives/edgar/data/1178336/000114420409004958/v138399_ex10-87.htm · v2 https://www.sec.gov/Archives/edgar/data/1178336/000114420409032598/ex10-97.htm
- `fhlb_services`: Federal Home Loan Bank of Atlanta / services agreement. v1 https://www.sec.gov/Archives/edgar/data/1331465/000119312507180530/dex103.htm · v2 https://www.sec.gov/Archives/edgar/data/1331465/000119312509067892/dex108.htm
- `tactical_agency`: Tactical Diversified Futures Fund / agency agreement. v1 https://www.sec.gov/Archives/edgar/data/1209709/000095012309062853/y02403exv10w12.htm · v2 https://www.sec.gov/Archives/edgar/data/1209709/000089914010000601/t080210c.htm
- `edentify_marketing`: Edentify / Trilegiant marketing agreement. v1 https://www.sec.gov/Archives/edgar/data/1091938/000129993306003969/exhibit1.htm · v2 https://www.sec.gov/Archives/edgar/data/1091938/000129993306006314/exhibit1.htm (v2 discloses clause 1(d), which v1 redacted)
- `neuronetics_consulting`: Neuronetics / consulting agreement, two successive amended-and-restated versions. v1 (filed 2026-05-05) https://www.sec.gov/Archives/edgar/data/1227636/000110465926055322/stim-20260331xex10d10.htm · v2 (filed 2026-05-22) https://www.sec.gov/Archives/edgar/data/1227636/000119312526235481/d138318dex101.htm. v2 contains 102 zero-width spaces, which exposed a normalisation bug (now fixed).
- `tlgy_collaboration`: TLGY Acquisition / StablecoinX / Ethena collaboration agreement. v1 https://www.sec.gov/Archives/edgar/data/1879814/000121390025065924/ea024961801ex10-1_tlgyacq.htm · v2 https://www.sec.gov/Archives/edgar/data/1879814/000121390025085171/ea025545901ex10-5_tlgyacq.htm. About 170 small edits; labelled per paragraph (word-diff groups named and graded by hand), so its labels are coarser than the others'.

Labels live in `eval/cases/edgar/<name>.json`. They were written by hand from an independent word diff,
not from Elle's output. Cosmetic differences (filing headers, page footers, converter spacing, signature
layout, typos) are marked `optional`: reporting them is neither a miss nor a false find.

Candidates set aside:

- `jackson_marketing` (Jackson Hewitt): v2 is an addendum to a different agreement, not a restatement of v1.
- `mdco_distribution` (The Medicines Company): two separate amendments (2nd and 8th) to one agreement, not versions of one document.
- `emergent_marketing` (Emergent BioSolutions): a real restatement, but the filer converted every curly quote to a straight one and reflowed the definitions, so about 4,600 changed words are mostly noise. Worth labelling later as a stress test.
- `xoma_collaboration` (XOMA): the two exhibits are different agreements filed together, not versions of one.
- `pmgc_consulting` (PMGC Holdings): agreements with different consultants, not versions of one.
