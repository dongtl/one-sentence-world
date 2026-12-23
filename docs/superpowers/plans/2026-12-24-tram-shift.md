# Last tram pressure coil implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace repetitive late cranking with a reversible decision shaped by the retained fact.

**Architecture:** Compile three pressure-sensitive latches into the ordinary game engine. Reuse timed delivery and canonical verification. Add a matching live readout and an isolated example.

**Tech Stack:** JavaScript modules, Node tests, isolated offline UI fixtures.

**Spec:** docs/superpowers/specs/2026-12-24-tram-shift-design.md

## Global Constraints

Keep the one-fact rules, old saves, rewards, free retries, both languages, themes and unrelated modes. No paid services, desktop, personal profiles, outside projects or external assets. Use verified repository files only.

## Review Focus

- Check that inherited charge changes the required coil settings, every accepted departure is exact, all coils matter, wrong latches are reversible and no reset can skip a live trip. Verify real distances, both rewards and a free retry.
- Check scope, model inputs, fallback, ambiguity, old saves and the four-choice campaign. Keep existing anti-bypass tests meaningful for the classic tram.
- Check the instrument against the compiled actions, including wrong totals, pressure, reload, undo, timer handoff and both languages on small screens.

## Task 1. Pressure coils on the late tram

- [ ] Record original offline replay and tests. Add failing cases to test/tram-shift.test.mjs for actual generation, model repair and exact charges. Run node --test test/tram-shift.test.mjs.
- [ ] Connect the tram program, synthesis and provider. Exercise charge, every latch combination, free retries, resets and both payouts. Compare the three historical departures and long offline pilot.
- [ ] Verify a failing isolated UI test, wire live instrument, labels, undo, reload and a separate demo. Run scripts/verify-shift-ui.mjs across languages and themes. Update READMEs with captures.
- [ ] Run full offline checks and affected UI suites. Review and integrate only verified project files.
