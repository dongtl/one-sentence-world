# Twin bells implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace recurring single-desk delivery with a two-trip musical puzzle that accepts either order.

**Architecture:** Reuse sprint acceptance and a stricter graph checker for the two live hits, retries and opposite endings. Store bounded evidence, derive the live controls from verified rules and use the existing choice flow.

**Tech Stack:** Node.js, ECMAScript modules, node:test, the isolated UI fixture.

**Spec:** docs/superpowers/specs/2026-12-24-twin-bells-design.md

## Global Constraints

Preserve all existing acceptance gates, the one-fact rule, bilingual play, themes and v2 saves. This game only. No personal profile, live provider, user settings or private data.

## Review Focus

- Check both first bells, both target pairs, exact pre-hit beats, binding to actual starting power (including zero), legal last-tick play and the one-fact exit. Compare a missed first and second trip, erasure and unexpected paths through resets.
- Verify that the model and local gates reject shortcuts, a paid retry, an unreachable beat, a fake victory or a mismatch between a reward and the screen. Check edited saves independently of cached numbers.
- Check automatic preview and generation against bounded history, legacy runs and manual challenges. Inspect the touch controls, routes, sight lines at 320 pixels and on short screens, bilingual text and all themes.

## Task 1. Replace the repeated timed challenge and verify the full journey

- [ ] Add red tests for selection, both orders, a missed trip and reset. Run node --test test/bells.test.mjs.
- [ ] Implement the repeated offer, offline generator, graph proof, client and model checks, saved evidence, music box and optional sounds.
- [ ] Exercise both recordings, expiry and recovery in scripts/verify-bells-ui.mjs. Verify that touch actions land. Check 320 pixel controls, languages and themes.
- [ ] Validate the 20-room history boundary, replay the 11 older exits and the current preference route. Update the two READMEs, package and measurement. Run the full Node suite and isolated UI checks before integration.
