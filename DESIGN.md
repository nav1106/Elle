---
name: Elle
description: Compare two versions of a contract; every change explained and cited to the exact sentence in both.
colors:
  back-in-black: "#16131f"
  mountain-heather: "#f0d9e4"
  decanting: "#c1a0ac"
  funkie-friday: "#4a3f4b"
  moonscape: "#806c79"
  heather-dim: "#c9b3bf"
  heather-quiet: "#a38f9b"
  raised-night: "#1e1a29"
  rule-hairline: "rgba(240, 217, 228, 0.14)"
typography:
  display:
    fontFamily: "Silkscreen, ui-monospace, monospace"
    fontSize: "clamp(3.2rem, 7.4vw, 7rem)"
    fontWeight: 700
    lineHeight: 0.9
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "clamp(2rem, 4vw, 3.4rem)"
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 500
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "\"ss01\", \"cv11\""
  document:
    fontFamily: "Source Serif 4 Variable, Georgia, serif"
    fontSize: "15.5px"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    letterSpacing: "0.02em"
  tag:
    fontFamily: "Silkscreen, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    letterSpacing: "0.04em"
rounded:
  none: "0px"
  focus: "2px"
spacing:
  gutter: "clamp(20px, 4vw, 56px)"
  section: "clamp(96px, 14vh, 160px)"
  row: "16px"
components:
  button-primary:
    backgroundColor: "{colors.mountain-heather}"
    textColor: "{colors.back-in-black}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 22px"
    height: "46px"
  button-primary-disabled:
    backgroundColor: "transparent"
    textColor: "{colors.heather-quiet}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.mountain-heather}"
    typography: "{typography.label}"
    padding: "0 4px"
    height: "46px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.mountain-heather}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "34px"
  chip-filter:
    backgroundColor: "transparent"
    textColor: "{colors.mountain-heather}"
    rounded: "{rounded.none}"
    padding: "0 12px"
    height: "30px"
  chip-filter-active:
    backgroundColor: "{colors.raised-night}"
  badge-modified:
    backgroundColor: "{colors.mountain-heather}"
    textColor: "{colors.back-in-black}"
    typography: "{typography.tag}"
    padding: "3px 6px 2px"
  badge-added:
    backgroundColor: "{colors.decanting}"
    textColor: "{colors.back-in-black}"
    typography: "{typography.tag}"
    padding: "3px 6px 2px"
  badge-removed:
    backgroundColor: "{colors.back-in-black}"
    textColor: "{colors.decanting}"
    typography: "{typography.tag}"
    padding: "3px 6px 2px"
  paper-sheet:
    backgroundColor: "{colors.mountain-heather}"
    textColor: "{colors.back-in-black}"
    typography: "{typography.document}"
    rounded: "{rounded.none}"
  drop-slot:
    backgroundColor: "rgba(240, 217, 228, 0.02)"
    textColor: "{colors.mountain-heather}"
    rounded: "{rounded.none}"
    padding: "14px 16px"
  drop-slot-filled:
    backgroundColor: "{colors.raised-night}"
  error-scene:
    backgroundColor: "{colors.decanting}"
    textColor: "{colors.back-in-black}"
---

# Design System: Elle

## Overview

**Creative North Star: "The Scanline Clerk"**

Elle is a night-shift reading room drawn in horizontal lines. The ground is Back in Black; everything that carries meaning (the mascot, the logo mark, button hovers, the active list row, highlighted spans) is built from the same 1px-on-4px scanline. The product's job is finding which line changed, so the line is both the ornament and the evidence. Contracts themselves sit on heather paper inside the dark shell, set in a book serif, so the reader always knows which surface is the document and which is the tool.

Density is calm on the landing page and tight in the compare workspace: one gutter token governs both, hairline rules divide regions, and there are no cards floating on cards. Corners are square everywhere in the UI. Motion is spent in one place at a time: the elephant assembles from lines once on load, parts around the cursor and re-knits with a spring; otherwise things move only when the user asks. The intensity target is striking and smooth, explicitly not overdone.

Confirmed rejections from the direction contract: no glass surfaces, no gradient text, and no "chat with your PDF" gradient blob with a prompt box.

**Key Characteristics:**
- Five-colour binding palette (palette.jpg), dark ground, heather ink.
- Scanline texture as the single recurring material.
- Pixel face (Silkscreen) for big statements, numbers, version tags and status badges only.
- Paper sheets for contract text; mono for spans, clause numbers and citations.
- Square corners, hairline rules, one soft shadow under paper.
- v1 is Moonscape, v2 is Decanting, everywhere.

## Colors

A dusky mauve-on-ink palette: one near-black ground, one pale heather ink, and three mauves that carry the v1/v2 semantics and raised surfaces.

### Primary
- **Mountain Heather** (mountain-heather): the ink of the whole system. Body text, headings, scanlines, the primary button fill, and the paper on which contract text is set.

### Secondary
- **Decanting** (decanting): v2 and "added". The v2 tag, added badges and dots, inserted-span highlights, the third line of the hero headline, focus rings, text selection, caret, and the error-scene ground.

### Tertiary
- **Moonscape** (moonscape): v1 and "removed". Removed dots, the removed badge's outline, deleted-span highlights, the mascot's v1 ghost and floor lines, filled v2 drop-slot border.

### Neutral
- **Back in Black** (back-in-black): page ground, ink on paper and on light fills.
- **Funkie Friday** (funkie-friday): the full-bleed "honest answers" band, scrollbar thumb, filled v1 drop-slot border, disabled button border.
- **Raised Night** (raised-night): selected list row, active filter chip, filled drop slot. One step above the ground, no shadow.
- **Heather Dim** (heather-dim): secondary text, ledes, nav links (9.6:1 on black).
- **Heather Quiet** (heather-quiet): tertiary text, metadata, citations, disabled labels (6.1:1 on black). This is the floor for text on the dark ground.
- **Hairline Rule** (rule-hairline): every divider and resting outline.

### Named Rules
**The Version Colour Rule.** v1 is always Moonscape and v2 is always Decanting, in tags, dots, highlights and the mascot's ghost/front figure. Never swap them and never use either for anything that is not a version or change type.

**The Paper Inversion Rule.** Contract text lives on Mountain Heather paper with Back in Black ink; on paper, selection inverts to black on heather. The tool chrome never uses the paper fill except for the primary button and the error scene.

## Typography

**Display Font:** Silkscreen (with ui-monospace)
**Body Font:** Geist (with system-ui)
**Label/Mono Font:** Geist Mono (with ui-monospace)
**Document Font:** Source Serif 4 Variable (with Georgia)

**Character:** a pixel face that matches the scanline mascot, set huge and sparingly, against a crisp neutral grotesk for reading and a book serif that makes contract text feel like a document rather than UI.

### Hierarchy
- **Display** (Silkscreen 700, clamp(3.2rem, 7.4vw, 7rem), 0.9, -0.035em on the hero): hero headline in uppercase, close-section statement, empty-state title, error codes (up to 9.5rem).
- **Headline** (Geist 500, clamp(2rem, 4vw, 3.4rem), 1.02, -0.035em): section headings, max 18ch.
- **Title** (Geist 500, 1.25rem, -0.02em): step titles, error-scene titles.
- **Body** (Geist 400, 16px, 1.55): UI and marketing copy; ledes capped at 46 to 48ch.
- **Document** (Source Serif 4, 15.5px, 1.7 in the workspace; up to 1.4rem on landing samples): contract text only, max 70ch.
- **Label** (Geist Mono 400, 12 to 14px): buttons, nav, clause numbers, char-range citations, file names, kbd.
- **Tag** (Silkscreen, 10.5 to 13px, 0.04 to 0.06em): V1/V2 tags, change-type badges, numbered step counters.

### Named Rules
**The Pixel Budget Rule.** Silkscreen is for statements, numbers and short status tags. Never set a sentence of running text, a button label or a citation in it.

**The Three Voices Rule.** Grotesk speaks for the tool, serif speaks for the contract, mono speaks for the evidence (spans, sections, characters). Keep each in its lane.

## Layout

One horizontal gutter, clamp(20px, 4vw, 56px), frames every surface. Landing sections are full-bleed bands separated by hairline rules, with vertical padding of clamp(96px, 14vh, 160px). The hero is a two-column grid (copy 1fr, mascot 1.05fr) bottom-aligned, with the elephant canvas absolutely placed at the right edge and capped at 820 by 740px.

The compare workspace is a fixed-height app shell (100dvh): a top bar, a filter row, then a three-column grid of change list (300 to 380px) and the v1 and v2 document panes. Rows inside the list are separated by hairlines, not gaps. Below 900px the shell becomes a scrolling page, the filter chips hold one horizontally scrolling row with the scrollbar hidden, the list caps at 46vh, and v1/v2 switch through a two-button tab strip; tapping a change scrolls the active document pane into view (smoothly, instantly under reduced motion). Below 980px the landing hero stacks with the elephant first; below 640px secondary nav links hide and only the Compare link remains. Error scenes are a two-column grid (stage, copy) that stacks below 760px.

## Elevation & Depth

Flat by default. Depth comes from tonal steps (Back in Black ground, Raised Night for selection, Funkie Friday for a full band) and from the paper-on-ink inversion. The one real shadow sits under the landing's paper sheet to lift the document off the night ground. The active cited span uses a 2px Back in Black ring as a state marker, not as elevation.

### Shadow Vocabulary
- **Paper lift** (`box-shadow: 0 30px 60px -30px rgba(0, 0, 0, 0.7), 0 2px 0 rgba(0,0,0,0.2)`): only under a paper sheet showing contract text on the dark ground.
- **Active span ring** (`box-shadow: 0 0 0 2px var(--black)`): the currently selected modified span inside a document pane, flashing in from 8px over 0.9s.

### Named Rules
**The Tonal Step Rule.** To show selection or grouping, step the surface colour (to Raised Night or Funkie Friday) and, where it earns it, overlay scanlines at very low opacity (0.035 to 0.12). Do not add shadows to chrome.

## Shapes

Square. Buttons, chips, badges, inputs, drop slots, panes and paper all have 0 radius; only the focus outline softens to 2px. Curves belong to the elephant alone (its silhouette, and the elliptical ground shadow under the bouncing error-scene elephant). Outlines carry meaning: solid hairline at rest, solid Heather on hover or focus, dashed for "unclear how" and for an empty drop slot, a heavier solid outline for "moved".

The scanline (`repeating-linear-gradient(to bottom, currentColor 0 1px, transparent 1px 4px)`) is the system's texture. It draws the logo mark, washes the primary button on hover, rises into drop slots on hover and drag, tints the active list row, and striped 2px-on-4px fills mark inserted and deleted text.

## Components

### Buttons
Tactile and plain: heather slab with mono label.
- **Shape:** square (0 radius), 46px tall.
- **Primary:** Mountain Heather fill and border, Back in Black Geist Mono 14px label, 0 22px padding.
- **Hover / Focus:** a scanline overlay fades in at 12% over 0.3s with the expo ease-out; pressing nudges it down 1px. Focus is the global 2px Decanting outline at 3px offset.
- **Disabled:** transparent fill, Funkie Friday border, Heather Quiet label, no scanlines.
- **Ghost:** no fill or border, heather mono label; hover underlines it and slides a trailing arrow 4px right.
- **Outline (compact):** 34px tall, transparent with a hairline border that turns heather on hover. Used for "New comparison" in the workspace bar and the nav Compare link.
- **On the error scene:** the retry button inverts (black fill, heather label) and empties to transparent on hover.

### Chips
- **Style:** 30px, square, hairline border, 13px Geist label preceded by a 9px square dot in the change-type colour (Heather modified, Decanting added, Moonscape removed, outlined square for moved, dashed square for unclear).
- **State:** pressed chips sit on Raised Night with a 35% heather border; unpressed chips drop to 55% opacity and strike through; hover turns the border heather.

### Change badges
Silkscreen caps, 10.5px: Heather fill for modified, Decanting fill for added, Back in Black fill with Decanting text and a 1px Moonscape outline for removed (Moonscape text would not hold up at that size, so the version colour rides on the outline), transparent with a 1.5px heather outline for moved, transparent with a dashed heather outline for unclear. "Unclear how" and "not found" are first-class states with their own badges, never hidden.

### Cards / Containers
- **Corner Style:** square.
- **Background:** Mountain Heather paper for contract text; Raised Night for selected or filled states; otherwise none.
- **Shadow Strategy:** only the paper lift (see Elevation).
- **Border:** hairlines; paper has none.
- **Internal Padding:** clamp(22px, 3vw, 40px) for document text; clamp(24px, 3.4vw, 44px) for landing sheets.

### Inputs / Fields (drop slots)
- **Style:** 112px-tall square slot, dashed 32% heather border, 2% heather wash, Silkscreen V1/V2 tag (V2 in Decanting), 17px Geist label, 13px meta line.
- **Hover / Drag-over:** border turns Decanting, scanlines rise from the bottom via clip-path over 0.6s, drag-over lifts 2px.
- **Focus:** solid heather border.
- **Filled:** solid border (Funkie Friday for v1, Moonscape for v2) on Raised Night, with a "clear" text link.

### Navigation
Logo mark (32px scanline elephant SVG) plus Silkscreen ELLE wordmark at left; Geist Mono 14px links in Heather Dim at right, turning heather and underlined on hover, ending in an outlined Compare link. Workspace bar: logo, mono v1 and v2 file names joined by an inline SVG arrow, engine label (hidden below 1180px), and the outline button.

### Document panes and highlights
Each pane has a Silkscreen V1/V2 tag, file name and mono length, then a heather paper well (margin 0 14px 14px) with its own Decanting scrollbar. Sentences carry a faint 4.5% ink wash; changed spans use translucent Moonscape (v1, struck through) or Decanting (v2) fills; the active span becomes a 2px-on-4px striped fill with a black ring. "Unclear" spans get only a 1px underline. Removals in the other pane show as a 3px Moonscape caret.

### Scanline Elephant (signature)
A canvas mascot sampled row by row into line chunks: heather front figure at 94% alpha, a Moonscape v1 ghost offset up-right at 26% alpha with some rows stretched toward the edge, and three Moonscape floor lines. The silhouette stands on four separate legs (near pair larger, far pair smaller and set back). Line weight carries the form: a light model from the upper left scales each chunk's thickness, so the head, ear and back get full lines while the belly underside, the far legs and the lower legs thin out and break up. Modes: hero (assembles from the right once on load over about 2s with a quartic ease-out, then parts within a radius around the cursor and springs back; a resize redraws in place without replaying, and there is no idle glitch), reading (a Decanting scan beam sweeps down while loading) and still. Reduced motion draws the final frame only.

### Error scene (signature)
Full-viewport Decanting ground with Back in Black ink: a huge Silkscreen error number, a Geist title, a plain line and detail, a mono back link (led by the shared SVG arrow, pointing left) and an inverted retry button; beside it a four-legged silhouette elephant bouncing over an elliptical ground shadow that shrinks as it rises (1.1s in-out, legs splaying at the apex). Poses vary by error: dizzy with orbiting stars (500), asleep with rising Zs (503), squashed under a square plank crate outlined in ink on the scene ground (413), head tilt with a pixel question mark (400/415/422), panting hops (429). Detail copy may carry commands or paths as inline code: Geist Mono at 0.88em on an 8% ink wash, never wrapping. Under reduced motion every loop stops and each pose holds its key frame (the 404 jump at its apex with legs splayed, the crate squash at full compression, the tilt with its question mark shown, the Zs risen), never a neutral stance.

## Do's and Don'ts

### Do:
- **Do** build texture from the one scanline token (1px line, 4px pitch, currentColor) and keep its opacity low on chrome (0.035 to 0.12).
- **Do** keep v1 on Moonscape and v2 on Decanting in every tag, dot, highlight and illustration.
- **Do** set contract text in Source Serif 4 on Mountain Heather paper, max 70ch, and citations in Geist Mono.
- **Do** keep UI corners at 0 and divide regions with the 14% heather hairline.
- **Do** use Heather Quiet (#a38f9b) as the dimmest text colour on the dark ground.
- **Do** give "unclear how" and "not found" their own visible treatment: the dashed-outline badge for unclear, a Decanting "not found" citation for a missing side.
- **Do** use the exponential ease-out (cubic-bezier(0.16, 1, 0.3, 1)) for state transitions and honour reduced motion by drawing final states, or for a looping illustration by holding its most telling key frame.
- **Do** draw directional arrows with the one shared SVG arrow (22 by 12 viewBox, 1.6 stroke, currentColor, mirrored for left), never a typed arrow glyph.

### Don't:
- **Don't** use glass, backdrop blur or gradient text.
- **Don't** use smooth decorative gradients; the only gradients in the system are hard-stop scanline stripes.
- **Don't** set running text, buttons or citations in Silkscreen.
- **Don't** add drop shadows to UI chrome; only paper gets the lift.
- **Don't** round UI corners; curves are reserved for the elephant and its ground shadow.
- **Don't** introduce colours outside the five-colour palette and its listed text steps.
