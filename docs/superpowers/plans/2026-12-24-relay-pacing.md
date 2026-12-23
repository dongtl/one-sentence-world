# Sky relay implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace a high-rejection, repetitive post-sprint production proposal with a range puzzle whose detour is forced by walking distance.

**Architecture:** Use the game compiler, real pathfinder and existing solver. Let the model select bounded flight parameters as an alternative to free-form generation. Render instrument readings from the current rules and routes.

**Tech Stack:** JavaScript ES modules, Node test runner and isolated UI fixture.

**Spec:** docs/superpowers/specs/2026-12-24-relay-pacing-design.md

## Global Constraints

Keep existing quality gates, old saves and exactly one carried fact. No private data, external model calls or personal desktop sessions.

## Review Focus

- Check both load changes, actual click-to-walk positions, last-turn catches, complete loss of range, free retries, reloading with a live clock and after the lift, and resets that keep only one fact.
- Check the boundary between model options and generated rules, malformed designs, manual jobs, history and genuine item identity. No cached label or magic room number should authorize a rule or a false preview.
- Check if the two routes change the next choice and the shorter range really needs a stop. Check the direct route, return dock, number visibility, bilingual text and actual mobile taps.

## Task 1. Build and verify the complete post-sprint experience

- [ ] Replay the three synthetic requests from the v0.40 release. Add tests in test/sky-relay.test.mjs for the offer, both flights, retry, reset and model boundaries. Observe failure with node --test test/sky-relay.test.mjs.
- [ ] Build app/game/puzzle-sky.mjs, connect puzzle-synthesis, puzzle-generator and provider. Check real routes, two rewards, no shortcut, no accidental repeat and no changes to manual offers.
- [ ] Add independent offline demo, instruments and English and Chinese instructions. Verify touch, reload and resize in scripts/verify-sky-ui.mjs. Update docs and package.
- [ ] Recheck the original fixtures and two longer runs with scripts/measure-four-choices.mjs --long. Run the full suite, review and integrate only tested changes.
