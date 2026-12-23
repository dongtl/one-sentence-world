# Crossing balance implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the first exchange crossing a choice of two useful outcomes and keep compulsory exchange loops out of future apparatus crossings.

**Architecture:** Reuse the two-bank recovery rules and graph proofs. Verify the decision at generation, client intake and selection time. Render a prediction only where the graph supplies a unique outcome.

**Tech Stack:** JavaScript modules, Node tests and isolated game fixture processes.

**Spec:** docs/superpowers/specs/2026-12-24-crossing-balance-design.md

## Global Constraints

Keep one retained fact, real crossing gates, existing modes, timers, saved rooms, themes and both languages. Use independent offline examples and mock models only. No user profiles, paid services, desktop or unrelated code.

## Review Focus

- Check that every qualifying crossing still requires the actual carried device, two true start polarities, a real trip and payment. Both orders must finish with different reserves. Guard against deadlocks, free resource loops and rollback after progress. Keep existing staged recovery, convoys and manual paths.
- Check the forced-trade proof against optional detours, unrelated switches, state-changing work, restores, stale claims and mock model repair. A single solver replay cannot prove a station is mandatory.
- Check the reserves forecast against all reachable wins without a reset, including ambiguous outcomes, old and altered saves, reloading, undo and bilingual narrow screens. Ensure it never spends a turn or promises a specific result when the result can vary.

## Task 1. Two banks, one exchange

- [ ] Baseline 556 tests and work/pilot45.mjs. Reproduce four compulsory triples. Add failing tests in test/crossing-balance.test.mjs for both orders, alternate paths and model retries.
- [ ] Update the journey recipe, proof and designer instructions. Run targeted tests, compare the same seeds and long runs. Check existing convoy and journey behavior.
- [ ] Verify failing cases for the live outcome in the inspector. Implement the verified prediction and isolated example. Exercise both languages, mobile and desktop, all themes, restore, undo and both payouts in scripts/verify-banks-ui.mjs. Update README files and captures.
- [ ] Run the complete offline suite, review and integrate only the verified files.
