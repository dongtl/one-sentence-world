# Star darkroom implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give repeat storage journeys a physically different puzzle and two real ways to carry a result onward.

**Architecture:** Extend the game program grammar with a reversible four-light circuit. Use the same checked expansion for automatic and model-selected puzzles. Interpret a matching room for the UI and for save recovery.

**Tech Stack:** JavaScript ES modules, Node tests, isolated UI fixture.

**Spec:** docs/superpowers/specs/2026-12-24-reset-grounds-design.md

## Global Constraints

Keep one fact only, the current director contracts and all acceptance checks. Preserve both languages, themes and saves. Use only offline fixtures and a simulated provider.

## Review Focus

- Check that different film choices require different physical switches, including non-default orders. Check for a zero-flip exposure, direct wins without resetting, undo paths, accidental soft locks and any reset that could keep a photo and fake a win.
- Check model tool availability, illegal inputs, repair, old saves, alternate jobs and item identity. No title, cached translation or stale design may authorize a rule or preview.
- Check both languages and three themes, touch hit targets and numbering, visibility of the goal and the current pattern in narrow views, reloading mid-exposure, reset warnings and the real sentence the next room receives.

## Task 1. Build and verify the repeated storage journey

- [ ] Reproduce the twelve v0.41 departures from synthetic saves. Write failing tests in test/star-plate.test.mjs for both boards, the one-fact reset, controller choices, carry, model boundaries and save validation. Run node --test test/star-plate.test.mjs.
- [ ] Implement app/game/puzzle-plate.mjs. Connect synthesis, provider, generator, program compiler, procedural art and recovery. Prove stored reserves, all lamp combinations and the two endings with real transitions.
- [ ] Build the bilingual instrument, reset and demo in app/web. Verify reload, taps, solving and controls with scripts/verify-plate-ui.mjs. Update the package and both READMEs with actual captures.
- [ ] Compare the exact twelve jobs and two fresh 45-room trajectories. Run all tests, review the branch and integrate only verified project changes.
