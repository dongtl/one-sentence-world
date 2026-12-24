# Timed memory choices implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for inline delivery.

**Goal** Stop repeating a single charge reset in nearby timed rooms.
**Architecture** Separate recent play detection from proposal scheduling. Compile a two-clock return puzzle using existing operations and verify it through both model and offline paths. Derive live help from the verified room.
**Tech Stack** Node.js, ES modules and the disposable headless UI tests.
**Spec** docs/superpowers/specs/2026-12-24-timed-recall-design.md

## Global Constraints

Use the isolated worktree, offline fixtures and mock providers. No existing browser profile, paid requests or user saves. Maintain three themes, both locales, the one-fact reset, old saves and unrelated navigation.

## Review Focus

- Inspect simultaneous clock expiry, undo and retained fact choices during a run.
- Check nonstandard approach tiles and misleading early or late returns.
- Check model titles, changed positions and cheaper solutions hiding old work.
- Check history truncation and pressure to replace one repetitive room with another.
- Inspect short displays, keyboard focus and old untrusted guidance after a reload.

## Task 1. Avoid replay, deliver a timed two-way choice

- [x] Reproduce the 29013 sequence and write failing tests for repeat detection, repaired model designs and both outcomes.
- [x] Separate the director's history check from the comet cooldown. Check the executable route in puzzle quality review, including server and client review.
- [x] Add the bounded hourglass grammar and proposal handling. Verify the equation, retries and different rewards with real engine actions.
- [x] Exercise an isolated demo, both locales, small viewports, keyboard or touch, reset and saved progress. Document the experience in both READMEs.
- [x] Regenerate the nine campaigns, compare repeated play, test old checkpoints and run node --test --test-reporter=spec. Review the whole branch before integration.
