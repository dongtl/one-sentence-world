# Play the saved flower implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the flowering plant two playable follow-ups in place of repetitive prism returns.

**Architecture:** Choose a bounded automatic promise from the saved fact and recent verified history. Bind a device to the original subject in the compiler and reuse the solver and client checks for both authoring paths.

**Tech Stack:** Node.js 22+, browser ES modules, node:test.

**Spec:** docs/superpowers/specs/2026-12-23-bloom-journeys-design.md

## Global Constraints

- Preserve identity, drawings and version 2 saves. English and Simplified Chinese, three themes.
- No new dependencies, no live APIs during verification.

## Review Focus

Check mixed old histories, depleted route pools, a model attempting to rebind an existing subject, nonstandard artwork and labels, and UI recovery after a missed deadline or cancelled reset.

## Task 1. Make the carried plant playable end to end

- [ ] Reproduce the 16 continuations. Write failing tests in test/bloom-journeys.test.mjs for automatic selection, binding, proof and manual exceptions.
- [ ] Extend app/game/director.mjs, puzzle-program.mjs, puzzle-quality.mjs, diagnostic-data.mjs and puzzle-synthesis.mjs. Add puzzle-bloom.mjs. Exercise both routes in the actual engine with and without memory. Use the same target in app/server/provider.mjs. Test invalid drafts, repairs and local checking.
- [ ] Add bilingual predictions and safe reset advice in app/web/ui.mjs. Test both routes through the independent garden demo in scripts/verify-bloom-ui.mjs. Recheck the garden and old saves.
- [ ] Document in both READMEs, update package metadata, rerun the original saved campaigns, and run node --test. Commit verified files only.
