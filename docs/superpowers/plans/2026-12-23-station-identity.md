# Device identity implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Let players identify a device and inspect it safely from a hint, even in a legacy room with repeated names.

**Architecture:** Allocate bounded bilingual names in the existing shared program compiler. Derive the number from stable room order at presentation time and reuse the normal selection path.

**Tech Stack:** Node.js 22+, browser ES modules, node:test.

**Spec:** docs/superpowers/specs/2026-12-23-station-identity-design.md

## Global Constraints

Preserve a single carried fact and existing saves, both languages and all themes. Only offline tests with isolated data. No new dependencies.

## Review Focus

Check inherited and resource names, collisions in just one language, bounded deterministic replay, old duplicate saves, stale hints after movement and language changes, and selection without unintended turns.

## Task 1. Keep station identity consistent through a whole turn

- [ ] Recreate the duplicate pollination save, then fail test/station-identity.test.mjs on the original compiler and assistance module.
- [ ] Resolve collisions in app/game/puzzle-program.mjs. Number hints using room order in app/game/assistance.mjs and cover a true offline transition, solver proof and legacy load.
- [ ] Exercise a disposable profile in scripts/verify-identity-ui.mjs before and after implementing number references and inspection links in app/web/ui.mjs, index.html and style.css. Check keyboard or pointer access, language changes, themes, small screens and stale links.
- [ ] Update the READMEs and package metadata. Run node --test and the existing gameplay, viewport and flower checks. Commit only verified paths.
