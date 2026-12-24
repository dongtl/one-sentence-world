# Tide Freight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** Replace easy repeated timed crossings with an order and route puzzle.
**Architecture** Detect playable shortcut paths through the actual navigation engine. Compile bounded schemas into ordinary timed canal programs. Drive the presentation from verified rules and the same walk planner.
**Tech Stack** ES modules, Node.js, HTML/CSS and isolated offline test processes.
**Spec** docs/superpowers/specs/2026-12-24-gate-crossing-design.md

## Global Constraints

No private configuration in tests, no live model calls, external artwork, destructive migration or changes outside this game. Preserve existing first encounters and player choices.

## Review Focus

- Verify the old charge route with real movement and clock ticks, including renamed or reordered programs, old histories, first and manual encounters, specialist rooms and a different shortest witness.
- Test actual pickup routes for every charge and pier map. Include reverse order, last beat, too far, wrong weight, the same crate twice, free retries from either shore, reward carry and reset abuse.
- Check the designer and client enforce the same playable orders and cooldown for complete, repaired and compact designs. Check exact previews, both languages, touch and keyboard access, small desktops, saves and isolated demos.

## Task 1. Make the walk across the canal count

- [x] Capture old paths in the actual 306-room sample, then reproduce them in test/freight.test.mjs. Add the verified history guard, the compact freight schema, and executable timer, pickup, delivery and retry rules.
- [x] Wire offline synthesis and the model contract through the shared review. Test complete programs, incorrect proposals and independent client replay.
- [x] Add a verified bilingual freight instrument, walking preview and isolated demo. Run scripts/verify-freight-ui.mjs, exercise failed deliveries, undo, transfers and reloads.
- [x] Rerun the sample, check saves, update both READMEs with new screenshots and version, verify the suite and request a complete change review.
