# Adjacent puzzle variety implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce repeat visits in adjacent solutions while keeping the first playable room safe.

**Architecture:** Derive reset and return evidence from existing typed history. Give automatic resource drafts two bounded local alternatives. Reuse the offline verifier and communicate the outcome through normal stages. Provide evidence to the AI designer on its first draft.

**Tech Stack:** Node ES modules, node:test, isolated UI test fixtures.

**Spec:** [Avoid repeating the same solution](../specs/2026-12-23-adjacent-puzzles-design.md)

## Global Constraints

One fact, the advertised fact challenge, all old saves, both languages, all three themes and the 128-candidate cap remain intact. Only local offline trials and mock providers. No live model requests or personal browsers.

## Review Focus

- Repeated presses and visits across a reset must not count as a return within one life.
- Exhausting alternatives or losing an asset check must deliver the original verified room with its original art, diagnostics and solution.
- Cancellation, the final permitted attempt and narrow explicit contracts must keep their prior behavior.
- A model design or older record with missing pattern data must not require another model request or disclose game text to diagnostics.
- Apparent novelty must survive complete campaigns without making old routes unsolvable.

### Task 1: Prefer a different choice when the previous solution repeats

**Files:** app/game/puzzle-quality.mjs, app/game/puzzle-synthesis.mjs, app/game/puzzle-generator.mjs, app/server/provider.mjs, test/puzzle-variety.test.mjs, scripts/measure-variety.mjs, package files and both READMEs.

**Interfaces:** Preserve public history, verification and generation stage formats. Compare normalized visits on verified solutions only.

- [ ] Reproduce the three adjacent pairs in four held-charge runs and measure water and mixed routes too. Run `node --test test/puzzle-variety.test.mjs` before changing implementation. Expect the repeated crossing to fail.
- [ ] Derive return and reset evidence, sample an alternate family with unchanged validation, retain the original on failure, add bilingual feedback and mock provider coverage. Rerun the focused cases. Expect all green.
- [ ] Compare the same twelve 20-room games offline, check new seeds, record changes and limitations in both languages.
- [ ] Run gameplay and interaction checks, commit the tested changes, run `node --test` and complete an independent review.
