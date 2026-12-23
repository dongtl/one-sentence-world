# Two shores implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the repeated full-tank opening with two distinct choices of what to deliver or keep.

**Architecture:** Bind the greenhouse preview to the director. Reuse the verified ferry. Use an executable reset and crossing proof for a new lighthouse program. Present only verified consequences.

**Tech Stack:** Node.js 22+, ECMAScript modules, node:test, disposable offline UI fixtures.

**Spec:** docs/superpowers/specs/2026-12-24-tidal-crossing-design.md

## Global Constraints

Preserve one-fact saves, manual play, both languages, three themes and established demos. Offline only with isolated saves, mocked providers and no desktop, private files or new dependencies.

## Review Focus

- Restrict the new promise to the original full water exit. Keep manual, later, old and no-director requests unchanged.
- Check both useful restores from the same lighthouse state and rule out a premature or empty-battery shortcut.
- Verify clock-free real walks, two crossings, outgoing light identity, exit balances, model rechecking and saved advice.
- Preserve ferry departure, payment versus return and cargo follow-ups, including older saves.
- Inspect mobile visibility and stale advice after wrong resets, choosing a different memory, restart and language changes.

## Task 1. Make a full tank change what happens on each bank

- [ ] Reproduce the original 28 starts and save three isolated legacy fixtures. Add failing tests for preview scope, actual crossings, alternate one-fact outcomes, invalid model and save claims in test/tidal-crossing.test.mjs.
- [ ] Implement the director, generator, graph checks, model contract and persistence in app/game, app/server and app/web. Verify existing ferries and follow-up cargo.
- [ ] Test the new map and memory interactions in scripts/verify-tidal-ui.mjs. Connect app/web, index.html and style.css. Play both routes, wrong resets and restarts across narrow and large viewports.
- [ ] Update both guides, record real play, compare the two samples, run regression tests and commit verified files only.
