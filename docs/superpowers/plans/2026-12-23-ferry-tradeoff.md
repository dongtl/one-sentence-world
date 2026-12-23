# Ferry tradeoff implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Compare spending cargo with switching the signal from the player's actual position.

**Architecture:** Reuse the solver, offline progression and cargo proofs in a disposable worker. Keep the guide compact and use a native dialog for the two totals.

**Tech Stack:** Node.js 22+, ES modules, node:test, project headless verifier.

**Spec:** docs/superpowers/specs/2026-12-23-ferry-tradeoff-design.md

## Global Constraints

Keep one carried fact, compatible saves, bilingual text, three themes and license. Use offline fixtures and isolated temporary profiles only.

## Review Focus

Check that estimates start on the current tile, replay legal no-reset exits, never leak a solution or mutate a save, and never promise an unverified next room. Look for stale worker results, keyboard moves behind the modal, misleading cargo labels after a reset, broken inspection or clipping on a small screen.

## Task 1. Compare two feasible deliveries at the point of choice

- [ ] Reproduce different outcomes from different approaches. Write failing tests in test/ferry-tradeoff.test.mjs for both loads, eligibility, alternative positions and degraded generation.
- [ ] Implement app/web/ferry-tradeoff.mjs and a local worker with verified offline progression. Return aggregate counts only.
- [ ] Add scripts/verify-ferry-tradeoff-ui.mjs, observe failure then wire index.html, style.css and app/web to the comparison. Verify controls, cancellation, screen sizes and save isolation.
- [ ] Document the conditions with bilingual screenshots and README text. Update package metadata. Run offline replays, browser regressions and node --test before committing.
