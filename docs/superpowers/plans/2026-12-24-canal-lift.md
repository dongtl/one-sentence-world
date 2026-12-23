# Canal convoy implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give recurring crossings a spatial choice with two distinct outcomes and fewer repeated actions.

**Architecture:** Compile two five-berth orders to ordinary program operations. Verify real journeys and rediscover the instrument from the exact program on reload. Reuse the current guide and map interactions.

**Tech Stack:** JavaScript modules, Node tests, isolated offline UI fixtures.

**Spec:** docs/superpowers/specs/2026-12-24-canal-lift-design.md

## Global Constraints

No paid services, player files, desktop or external assets. Preserve all quality gates, early play, other modes, old saves, themes and both languages. Follow the existing delivery flow.

## Review Focus

- Verify both polarities of the inherited object. Opening requires #3, the canal starts closed, dispatch requires the far bank and a genuine order. Check all resets, all positions, both payouts and that one new true fact can travel onward.
- Inspect order validation, retries, fallback, spacing and model repair. Reject changed mechanics and stale text as evidence for a live convoy. Keep manual, early and old missions playable.
- Check that order, available moves, winch numbers, boat direction, handoff, undo, reload and previews agree with actual operations on small and large screens in both languages.

## Task 1. Interchangeable cargo orders

- [ ] Reproduce the v0.42 crossings. Write failing cases in test/canal-convoy.test.mjs for an actual auto repeat, both rewards and a rejected mock design. Run node --test test/canal-convoy.test.mjs.
- [ ] Implement app/game/puzzle-convoy.mjs and connect synthesis, provider and compiler. Enumerate real swaps, winnings, resets, old saves and manipulated charts. Compare the twelve departures and a fresh long pilot.
- [ ] Wire map, controls, reload, original cargo artwork and an isolated convoy demo. Run scripts/verify-convoy-ui.mjs in English and Chinese under all three themes on desktop and touch. Verify undo, exit, and both payments. Update both READMEs with captures.
- [ ] Run the full offline suite and affected UI tests. Review and integrate only verified project files.
