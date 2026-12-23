# Four distinct offers implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give a four-fact exit four meaningful directions without generating four rooms.

**Architecture:** Share one resolver across preview and generation, with an ephemeral identity-bound resource hint. Extend the resource builders for low starting amounts and timed challenges. Require an actual fork or a necessary clock through graph validation.

**Tech Stack:** Node.js, ECMAScript modules, node:test, isolated local fixtures.

**Spec:** docs/superpowers/specs/2026-12-24-four-choices-design.md

## Global Constraints

Only change this game. No real model, player save or personal browser. Retain one carried fact, old saves and supported language and theme options.

## Review Focus

- Compare the two resource offers and the two inherited-device offers at real paired exits. They must differ by the required objective, not just their captions. Check low reserves, zero, long runs, old saves and selection previews in both languages.
- Confirm manual, single-device, legacy, numeric-only and specialist openings keep their prior contracts. A transient request must never retain a second fact, stale role, typed phrase or unchosen reserve, and previewing must not generate candidate rooms.
- Check the solver and client both reject a fake trade branch or a cosmetic clock with a hidden slower bypass. Check economic limits, timeouts, soft locks, repetition, cold starts, late difficulty and whether four ordinary options remain visible on a small phone.

## Task 1. Remove clashes from automatic four-card choices

- [ ] Replay the 18 fixtures and write failing scope, collision, counterexample and low-amount tests in test/four-choices.test.mjs.
- [ ] Implement shared rules in app/game and app/web/progression.mjs. Extend procedural and simulated model contracts, verification and projection.
- [ ] Write failing interface tests in scripts. Update app/web for preview, confirmation, guidance and small-screen play.
- [ ] Replay every branch, check old and deep saves, run the full suite, document both languages and commit only the verified files.
