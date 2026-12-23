# Cargo shortcut implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make a full ferry delivery unlock a genuine time-saving choice in the next room.

**Architecture:** Use the existing single fact, director, puzzle program and solver. Verify alternative starts against the same room. Tell the player about the opportunity before departure, at the exit and on arrival.

**Tech Stack:** Node.js 22+, ES modules, node:test, the project's isolated headless verifier.

**Spec:** docs/superpowers/specs/2026-12-23-cargo-dividend-design.md

## Global Constraints

Respect the existing noncommercial license, saves, both languages and all themes. No personal data, live providers or user sessions in tests.

## Review Focus

Check exact resource accounting, real time savings for both baselines, manual wins with three units, misleading previews after a reset, cloned or forged proofs, history exhaustion, fallback, and older saves without ferry annotations.

## Task 1. Tie the cargo decision to a verified shortcut

- [ ] Reproduce the six original pairs. Add failing tests in test/cargo.test.mjs for both starting amounts and resources, mock designs, anti-bypass and manual direction.
- [ ] In app/game add puzzle-cargo.mjs and update the director, synthesis, quality review, projections, history and provider instructions. Require a second solve proving the different route from the same map.
- [ ] Test the actual ferry-to-cargo transition in scripts/verify-cargo-ui.mjs before implementing the bilingual previews and clickable opening controls in app/web. Cover undo, reload and a losing reset.
- [ ] Replay the original pairs, run mock and offline tests, layout regressions and node --test. Update package versions, README files and images. Commit only the verified changes.
