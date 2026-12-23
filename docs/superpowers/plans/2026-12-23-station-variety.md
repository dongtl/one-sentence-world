# Repeated stations and echo timing

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Break up adjacent production jobs with a clock the player can deliberately time.

**Architecture:** Record optional evidence from the accepted witness, and consider an echo variant before the usual production candidate. Use existing movement, clock, memory and solver rules. Show actual clock readings.

**Tech Stack:** JavaScript modules, Node tests, isolated offline page fixtures.

**Spec:** [Break up repeated production runs](../specs/2026-12-23-station-variety-design.md)

## Global Constraints

Keep the 128-attempt ceiling, all chosen contracts, older saves, both languages, three themes and existing demo storage. Use simulated providers only.

## Review Focus

- A renamed room or an extra conversion must not defeat evidence of repeated work.
- A free retry must require a first launch, preserve memory dependence and avoid resource farming.
- A turn at 1 must charge nothing and 0 must require relaunch. Include different board distances.
- A demo must never replace existing progress or invoke the model.
- Preserve reset, crossing and routing requirements, and make expired clocks recoverable.

### Task 1: Vary the next job after a recurring pair of devices

**Files:** app/game/puzzle-echo.mjs, puzzle-synthesis.mjs, puzzle-quality.mjs, puzzle-generator.mjs, diagnostic-data.mjs, app/server/provider.mjs, app/web/assistance-ui.mjs, offline-demo.mjs, ui.mjs, test/puzzle-echo.test.mjs, scripts/verify-echo-ui.mjs, scripts/verify-puzzles.mjs, both READMEs and version files.

**Interfaces:** Generate through synthesizePuzzle(context), verify history with readPuzzleHistory and puzzleHistoryEntry, and validate both prices in the same engine used for gameplay. Compare data from scripts/verify-puzzles.mjs.

- [ ] Reproduce the repeat with the real solution roles and a renamed room. Run node --test test/puzzle-echo.test.mjs before and after the fix.
- [ ] Test the signal, expiry, power and water outcomes, different placements, missing memory, older histories and a mock designer.
- [ ] Verify ?demo=echo with private storage. Exercise both languages, timing, saves and themes. Check seeds 20261204 and 781045 over twenty rooms each.
- [ ] Update the guides, commit and run node --test. Review the complete change once.
