# Switchback lifts implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for inline delivery.

**Goal** Make repeated lift rooms require planning a changeover while preserving saved rules.
**Architecture** Enumerate the small steering graph, compile its chosen order into the existing action language, and derive the UI from verified room rules.
**Tech Stack** Node.js, ES modules, HTML, CSS, built-in tests.
**Spec** docs/superpowers/specs/2026-12-24-lift-coupling-design.md

## Global Constraints

Work in the isolated branch with synthetic battery campaigns, mock providers, and owned headless test profiles only. Preserve old saves, the three themes, English and Chinese. No paid services, external assets, personal browser sessions, player files or unrelated projects.

## Review Focus

- Check the ten-room production context, family cooldown and first lesson, saved state versus new generation, history filtering, proposed and repaired programs on server and client, including renamed lifts and unrelated deliveries.
- Verify every starting charge, the marked floor, independent stop behavior, meaningful one- and two-change routes, recovery from wandering, expired receipts, undo and carrying one fact.
- Inspect both languages, three themes, compact and stacked layouts, visible switch state and projected alignment. Check local-only test isolation.

## Task 1. Require a marked changeover for repeat lift puzzles

- [x] Reproduce the old four steering routes in test/switchback.test.mjs. Run node --test test/switchback.test.mjs and expect a missing changeover. Add app/game/lift-orders.mjs and adapt app/game/puzzle-lifts.mjs. Expect bounded, recoverable routes from every charge with two viable rewards.
- [x] Add tests for AI proposals, cooldowns, legacy restoration, carrying a delivery and repair bypasses. Update app/game/check-proposal.mjs, app/game/puzzle-quality.mjs and app/server/provider.mjs. Expect both review paths to reject an old routing job after a prior lift.
- [x] Extend scripts/verify-lifts-ui.mjs before implementing the rehearsal cues and isolated demo. Check compact screens, touch and keyboard, undo, delivered rewards, translations and reload. Fix singular cost labels in the plotter with an assertion in scripts/verify-plotter-ui.mjs.
- [x] Run nine seed comparisons, save and four-choice checks, lift and plotter UI, viewport and node --test --test-reporter=spec. Expect no old shortcuts on switchbacks, both payouts, loadable saves and green suite. Update package metadata and both READMEs. Commit the verified changes and request the final branch review.
