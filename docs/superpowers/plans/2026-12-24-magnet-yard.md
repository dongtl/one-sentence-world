# Magnet yard implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for inline delivery.

**Goal** Break the repeated flower economy with a shielded cargo-order puzzle and a choice of two rewards.
**Architecture** Expand a bounded cargo proposal to a normal memory program. Inspect compiled rules before guiding players. Retain the garden fallback and every-win checks.
**Tech Stack** Native Node.js modules and tests, isolated local UI fixtures.
**Spec** docs/superpowers/specs/2026-12-24-magnet-yard-design.md

## Global Constraints

Use Node.js 22 or later. Keep one fact, all three themes, Chinese and English, existing saves and unchanged manual choices. Only disposable local campaigns and simulated models. Do not access personal sessions, private data or other projects.

## Review Focus

- Check every legal cargo placement, both machine orders and a change of mind, including safe empty returns and attempts after signing.
- Verify start conditions with a false device, missing memory and a reset. Re-check program identity on load and avoid acting on forged hints.
- Exercise a malformed model proposal, legitimate choices and fallback. Check history pressure and compatibility with old gardens.
- Check keyboard, mobile and desktop access to the car, three loads and signing in both languages. Inspection must never act.
- Verify demo save isolation, high-water and high-charge finishes, next sentence, guide removal and old saves.

## Task 1. Offer the magnet yard

- [x] Replay 41 device trades. Write failing cases in test/magnet-yard.test.mjs. Implement the finite puzzle in app/game/puzzle-magnet.mjs, hook up puzzle-synthesis.mjs and verify both paths and action guards.
- [x] Support a bounded proposal through app/game/puzzle-generator.mjs and app/server/provider.mjs. Validate recognition, snapshots and optional artwork. Test failure, retry, persistence and fallback.
- [x] Add a bilingual board, guide and demo through app/web, index.html and style.css. Exercise with scripts/verify-magnet-ui.mjs using both languages, storage isolation and three themes.
- [x] Compare all 41 previous trade offers and mixed runs. Update both guides and version, run node --test --test-reporter=spec then integrate only verified changes after review.
