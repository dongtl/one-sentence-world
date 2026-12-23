# A counter puzzle with two ways out

> **For agentic workers:** Use superpowers:executing-plans for inline execution.

**Goal** Reduce the recurrence of collector and processor interactions without weakening any chosen mechanic.

**Architecture** Give the existing compiler a bounded dial program. Use the current engine, real movement, reversible switch and a display derived from counter rules.

**Tech Stack** Native JavaScript modules, Node tests and a private headless player.

**Spec** [Tide scales](../specs/2026-12-23-tide-scales-design.md)

## Global Constraints

Retain both languages and themes, old saves, the greenhouse, the depot's isolated save and the 128-candidate bound. Never call a paid model.

## Review Focus

- The two endings require an incoming fact and an exact calibration before either payment. A player can recover after overshooting.
- Counters never depend on silent clamping. UI and actual steps agree.
- Preserve the chosen generation contract. The new demo may not touch an existing run or use a provider.

### Task 1: Replace repeated production with an exact dial puzzle

**Files** app/game/puzzle-balance.mjs, puzzle-synthesis.mjs, app/server/provider.mjs, app/web, index.html, style.css, test/puzzle-balance.test.mjs, scripts/verify-gameplay-ui.mjs, both READMEs.

**Interfaces** Generate from history via synthesizePuzzle, compile and solve under the normal acceptance rules. Verify both expected charge values in following rooms. Show the dial on the board and expose ?demo=balance with separate storage.

- [ ] Start with a failing test for a repeated sequence history and two distinct playable paths. Run node --test test/puzzle-balance.test.mjs.
- [ ] Add the program, verify the counter, recovery, memory dependence, and the two end states. Keep special challenge contracts unchanged.
- [ ] Test the new sample in Chinese and English, including small viewports. Re-run 20 rooms each for seeds 20261204 and 781045.
- [ ] Document measured results, commit and run node --test, then perform one independent branch review.
