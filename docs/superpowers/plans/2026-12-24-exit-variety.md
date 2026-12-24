# Distinct exit jobs implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for inline delivery.

**Goal** Give players a real choice where water and an earned device previously promised the same reset or crossing.
**Architecture** Bind a temporary choice role to one earned fact on a collision. Recompute the alternate job centrally, enforce its mechanics with the existing device proof, and surface it through the same preview.
**Tech Stack** Native Node.js ES modules, Node tests and local disposable fixtures.
**Spec** docs/superpowers/specs/2026-12-24-exit-variety-design.md

## Global Constraints

Use Node.js 22 or later and existing modules. Keep one carried fact, both languages, all themes and existing saves. Only disposable offline campaigns and simulated model fixtures. Avoid personal data, live saves, credentials and unrelated projects.

## Review Focus

- Check false device states, missing or truncated history, stale roles and unselected data in the request or save.
- Check paired exits, opening promises, dedicated offers, manual modes, in-room retries and non-colliding branches.
- Compare both alternate jobs against every-win proof, including model rejection, repaired drafts and client-side fallback.
- Check for exhausted variants and repeat pressure after mixed play. Do not relax existing difficulty gates.
- Check the bilingual card, edited sentence, and confirmed outcome agree on compact screens.

## Task 1. Separate ordinary water and device offers

- [x] Use the 29011 exit 3 failure and the 125 historical collisions to establish the baseline. Write red tests in test/exit-variety.test.mjs and a bilingual regression in scripts/verify-fact-routes-ui.mjs.
- [x] Update app/web/progression.mjs for choice scoping, app/game/director.mjs for alternate jobs and app/game/puzzle-quality.mjs for request normalization. Reuse active device proofs, adapt app/game/puzzle-journey.mjs and puzzle-garden.mjs for a device-powered trade when a straight swap repeats the preceding family. Update journey-proof.mjs, diagnostic-data.mjs, the provider prompt and device-preview.mjs to cover this job. Evaluate the candidate pool.
- [x] Exercise model acceptance and rejection, offline fallback, old saves and typed previews. Compare real wins, families and solution patterns across old and new samples. Run node --test --test-reporter=spec.
- [x] Update README.md and README.zh-CN.md with verified examples. Bump version and commit only the verified scope.
- [x] Run independent review and inspect main before a fast-forward release.
