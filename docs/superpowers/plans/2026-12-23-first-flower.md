# First flower implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make all three greenhouse exit choices visible and give the actual carried seedling a necessary playable role.

**Architecture:** Share one flower decision across preview and generation. Use the existing flower puzzle grammar and quality proofs. Reuse board artwork and keep the choice sheet accessible at small sizes.

**Tech Stack:** Node.js 22+, ES modules, node:test, isolated offline UI fixtures.

**Spec:** docs/superpowers/specs/2026-12-23-first-flower-design.md

## Global Constraints

Keep all existing demos, single-fact inheritance, v2 saves, both languages and three themes. No new dependencies, network tests, private files or live model calls.

## Review Focus

- An unrelated plant with a matching label or a later repeated fact must not trigger the opening contract.
- A returned greenhouse checkpoint should offer the original three truthful choices again.
- An older generic flower save should keep its room, current position and next exit.
- Manual challenges, stale dialog focus and changes to the configured generation mode must not leave a stale promise or hide cost.
- Independently designed flower rooms might use other device names and geometry. Avoid imposing the offline machine list on them.

## Task 1. Carry the greenhouse seedling into a playable second room

- [ ] Reproduce the passive flower on 16 matched saves and the missing mobile choice. Add failing tests in test/first-flower.test.mjs for identity, a required flower action, both follow-ups and model repair.
- [ ] Connect app/game/director.mjs and puzzle-generator.mjs to the existing verified bloom rules. Test generation and local revalidation, including legacy and manual requests.
- [ ] Prove the choice sheet, return, saves and billing copy in scripts/verify-first-flower-ui.mjs. Implement the preview, demo and responsive choices in app/web and style.css. Check both languages and three themes. Replay the measured opening cases and verify independent old saves.
- [ ] Update the English and Chinese guides with the measured choices and screenshots. Run targeted UI checks and the complete test suite. Commit the verified files only.
