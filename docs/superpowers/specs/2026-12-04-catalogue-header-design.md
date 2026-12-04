# Complete catalogue and compact game header

Refines the already authorized adaptive-gameplay design from2026-12-04. The user reports a visible map number missing from the clipped catalogue and asks whether the large permanent header is appropriate. Retain inline execution, C isolation and integration/push preferences. No new gameplay, models or dependencies.

## Findings and approach

At1536x732 the old header and intro put play at y162. The catalogue's434px list sits in a347px details box; its scrollHeight equals clientHeight and scrollTop cannot change, so the outer box clips the final entries. Native details wraps its non-summary content, preventing the assumed direct flex sizing.

Use an explicit bounded catalogue body and a real scrolling list. Keep complete names and minimum44px entry targets. Show total count, and show the visible range plus up/down controls only when overflowing; selecting a map marker locally reveals its matching entry. Ordinary8-entry rooms fit at1536x732 and1366x768; larger or long-name rooms remain locally navigable in wide and compact layouts.

Keep a44px desktop settings row and a compact room strip (tag/title, inherited fact, room-information disclosure). Put AI/source and diagnostic export into the disclosure; translation warnings/retry and generation/save warnings remain visible when present. Ordinary desktop play begins at y<=96; long titles at y<=120, without shrinking gameplay text globally. The disclosure does not resize the play surface, yields to play/modal/audio, and closes with Escape and focus restoration. Phone controls remain usable and responsive.

## Approaches

Globally shrinking the page would reduce readable controls. Forcing every generated entry onto one screen cannot handle unbounded text/entry counts. The chosen local scrolling and compact header build on the previously approved viewport design; these are implementation calls within the user's requested outcome. Cost: large catalogues still scroll internally and source/diagnostics require one expansion.

## Constraints and evidence

Preserve exact saved game bytes for all view-only interactions, zh/en, forest/graphite/paper, audio, engine/undo, main.env and saves; Node>=22, no added dependencies/media/model requests, no HiveScope or desktop/browser control. Use own offline browser and explicit game.pen URI only. Native design mirrors layout. Prove real pointer access to final/selected entries, repeated scroll/focus/resize, long names, details Escape/outside-click and no action overlap; run existing viewport/gameplay/full tests. Archive hashed private evidence before owned cleanup.
