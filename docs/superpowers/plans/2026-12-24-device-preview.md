# Device choice preview implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for inline delivery.

**Goal** Make the third device choice as understandable as the water and charge choices.
**Architecture** Use the same director target and history as room generation. Present the enforced mechanics with a bilingual label and actionable tip in both the card and confirmation.
**Tech Stack** Node.js ES modules, built-in tests, and disposable headless fixtures.
**Spec** docs/superpowers/specs/2026-12-24-device-preview-design.md

## Global Constraints

Use Node.js 22 or later and existing modules. Keep both languages, three themes, one carried fact and prior saves. Use isolated offline runs and simulated models only. Do not change live saves, credentials or other projects.

## Review Focus

- Compare each ordinary offer to what the verifier actually enforces, including waiting and one-way operations.
- Check the special automatic device branches, paired history, manual overrides and in-room resets.
- Look for lost device numbers or labels, stale copy after edits, and clipped choices on small screens.
- Check that a preview does not generate a room, mutate a run, or change the save protocol.
- Check offline and simulated model outcomes against the same offer.

## Task 1. Explain device choices before commitment

- [x] Reproduce the source-only card on a won seed 29011 save in scripts/verify-fact-routes-ui.mjs. Add red tests in test/device-preview.test.mjs for all ordinary offers, old histories and special choices.
- [x] Add app/web/device-preview.mjs to describe the automatic director target and reuse existing special device copy. Wire app/web/ui.mjs and style.css for cards and confirmations. Keep source numbers and manual choices.
- [x] Check previews against real offline wins, simulated model designs and reloads. Verify both languages, all themes and compact layouts. Confirm no requests on preview.
- [x] Update both READMEs and the version. Run node --test --test-reporter=spec and check scope before committing the implementation.
- [x] Complete an independent review and verify main before release.
