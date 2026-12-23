# Twin harbor implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make spending cargo and switching the signal both worth considering over two rooms.

**Architecture:** Assign opposite manual distances by seed and stage, place ferry jobs using the game's own walks, and verify both manual starts against the express route. Use one resource fact. No global state or generated answer tables.

**Tech Stack:** Node.js 22+, ES modules, node:test, isolated project UI verifier.

**Spec:** docs/superpowers/specs/2026-12-23-ferry-balance-design.md

## Global Constraints

Preserve the license, saves, one-fact rule, existing demo links, both languages and three themes. Test with mock providers and isolated offline fixtures only.

## Review Focus

Check that opposite advantages come from actual walks and never from altering prices after a choice. Probe both resource quantities on the same board, forged or mismatched model savings, stale offers, fixed demo and save compatibility, mission timing, mobile access and accidental extra carried state.

## Task 1. Balance both sides of the harbor crossing

- [ ] Repeat 192 original decisions and capture the fixed 18-turn discount. Write failing tests in test/ferry-balance.test.mjs for real advantages, both cargo amounts, the director and provider repair.
- [ ] Update app/game ferry placement, cargo layouts, quality checks and prompt provenance plus app/server/provider.mjs. Replay simulated generations and ensure both quantities get the same board.
- [ ] Verify a new campaign-style demo through scripts/verify-ferry-balance-ui.mjs. Add concise bilingual clues using existing controls, screenshots, versions and both README files.
- [ ] Check existing demos, saved games, feedback and viewport behavior. Run the paired design experiment, an independent sample, and the full suite. Commit only verified project files.
