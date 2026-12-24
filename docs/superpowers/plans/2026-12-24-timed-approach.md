# Timed approach implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for inline delivery.

**Goal** Prevent device walks from silently spending a feasible countdown.
**Architecture** Use compiled one-way dependencies to guide the existing walk planner. Forecast with engine actions before changing a device approach. Keep the player in control of interactions and any move from an adjacent square.
**Tech Stack** Node.js, ES modules, CSS and the existing disposable UI test runner.
**Spec** docs/superpowers/specs/2026-12-24-timed-approach-design.md

## Global Constraints

Use the isolated worktree, offline fixtures and mock providers. No existing browser profile, paid requests or user saves. Maintain three themes, both locales, the one-fact reset, old saves and unrelated navigation.

## Review Focus

- Check that both previously bad and still-good approaches use the real movement and clock rules. Check the end of a one-tick window, old checkpoints, optional repositioning, non-linear timed rooms, exact beats and exits.
- Compare preview, catalogue, action execution and undo. Make sure manual tile choices stay literal, no interaction or reset is automatic, and no saved or model-reported solution is needed.
- Check both locales, compact and narrow layouts, keyboard and touch, demo save isolation, and the cost of a route calculation during rendering.

## Task 1. Avoid timeouts caused by the chosen side of a timed device

- [x] Write test/timed-approach.test.mjs with the five failing production paths. Run node --test test/timed-approach.test.mjs first to see the timeout. Verify the final tick, the two earlier legs and direct tile clicks.
- [x] Update app/game/navigation.mjs to use a bounded projection only for forced linear clocks. Test independent device orders and the shared catalogue. Replay old and new journeys including saved rooms and exact-beat controls.
- [x] Create scripts/verify-resonance-ui.mjs and an offline example. Add bilingual route feedback, including an optional reposition when already beside the device. Verify click, preview, reload, undo and both clock outcomes on short screens and phones.
- [x] Document the change in both READMEs, update package metadata, run node --test --test-reporter=spec and relevant UI regressions. Commit the verified tree and run the final branch review.
