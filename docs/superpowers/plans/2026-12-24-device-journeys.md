# Device journey implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Carry the difference between two device choices through later generated rooms.

**Architecture:** Use a transient role hint and a rotation over three verified jobs. Reuse the procedural builders with the inherited device as an operator. Enforce the contract in the existing graph review. Share the offer between the UI and progression.

**Tech Stack:** Node.js, ECMAScript modules, node:test and isolated headless fixtures.

**Spec:** docs/superpowers/specs/2026-12-24-device-journeys-design.md

## Global Constraints

Only this game. Preserve old saves, manual and numeric choices, earlier specialist openings, the single-fact contract, bilingual controls and three themes. Offline tests with disposable profiles and simulated providers only.

## Review Focus

- Verify that a real pair at the same exit maps to two incompatible challenges, including old saves, originally passive objects, value zero and history rolling over at twenty. Exclude manual, old, resource and earlier specialist paths.
- Check every winning path has to operate the selected original device. Check actual reset, crossing and reversible work. Look for unsupported model claims, passive replacements, altered inherited state and attempts to bypass the checks on a remote response.
- Look for late dead ends or accidental repeats, false numerical resource messages for binary facts, misleading on-board instructions, and a hidden fourth option in English or Chinese. Check that preview and generation agree without generating both rooms or retaining a second fact.

## Task 1. Make device roles drive a rotating choice of real jobs

- [ ] Reproduce ten real follow-up pairs. In test/device-journeys.test.mjs write failing scope, rotation, role, proof, simulated provider and old-save cases.
- [ ] Implement the role hint, director, builders and acceptance in app/game, app/server and app/web. Exercise both choices, real one-fact resets and later difficulty.
- [ ] Write failing interaction and layout checks in scripts, then add compact bilingual previews with manual overrides and accurate on-board feedback.
- [ ] Replay the original pairs, run continuous offline campaigns through history eviction, verify the UI and full suite, update both guides and commit only the reviewed project files.
