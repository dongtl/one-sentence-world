# Complete catalogue and compact header implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline, already selected in this conversation. Steps use checkbox syntax.

**Goal:** Make every numbered device reachable and reclaim permanent header space for gameplay.
**Architecture:** A bounded normal catalogue body inside native details owns a truly scrolling list and optional range controls. A compact header/room strip folds secondary metadata without changing game state.
**Tech Stack:** Node>=22, dependency-free ES modules/CSS/Canvas, native pen.dev and owned offline headless browser.
**Spec:** docs/superpowers/specs/2026-12-04-catalogue-header-design.md

## Global Constraints
- No model calls, new dependencies/media, HiveScope or desktop/browser control.
- Preserve .env/saves and exact save bytes for view-only operations, zh/en,3 themes, audio, engine/undo, Dong/PolyForm Noncommercial1.0.0.
- Catalogue entries minimum44px; bounded list, count and overflow-only navigation; ordinary desktop play top<=96px, long titles<=120px; no global font shrinking.

## Review Focus
- All items, including exit/last and long multilingual labels, remain reachable by real pointer and keyboard through every catalogue layout.
- Resize, hidden/open native details and changed room/selection cannot create clipped content, resize loops or lost focus.
- Short desktop and narrow/keyboard-reduced viewports keep operations, feedback and metadata controls usable.
- Folding source/diagnostics cannot hide actionable translation/save/generation failures or obstruct current actions.
- View-only navigation preserves saved bytes, command/undo semantics, unique live outputs and zero additional model requests.

### Task 1: Complete catalogue and compact room chrome
**Files:** index.html,style.css,app/web/catalogue.mjs(new),play-panels.mjs/viewport.mjs/ui.mjs as necessary; app/game/i18n.mjs; scripts/verify-viewport.mjs; bilingual README/version/release and native design evidence.
**Interfaces:** attachCatalogueViewport({catalogue,list,body,nav,previous,next,range,count,host=window}) returns refresh/dispose and owns local geometry/navigation only; UI/engine IDs retained. Existing attachViewportLayout measures allocated map; selected catalogue entry revealed locally only. Room metadata is a native details view, never persistence.
- [ ] Verify baseline283 tests and record clipped list/root cause. Add RED browser assertions for real last-entry reachability, selected entry reveal, range navigation and ordinary/long header budget plus metadata focus/error/state behavior. Expected old layout fails those assertions.
- [ ] Mirror the compact header and complete catalogue in our explicit native game design. Implement bounded catalogue body, overflow navigation and compact secondary metadata. Expected targeted directory checks GREEN.
- [ ] Run existing78 viewport/locale/theme matrix, new real pointer/keyboard cases, gameplay UI and whole suite; inspect actual/native images, update release docs and commit. task-done: D:/soft/nodejs/node.exe --test, expected283/283 PASS.
- [ ] One fresh final branch review, effect-based regrade, one Important/Critical TDD fix pass; archive deferred minors/rulings. Under retained authorization integrate/push, verify merged main, archive private evidence with per-file hashes and clean only owned worktree.
