# Split-cycle routing puzzles

> **For agentic workers:** Use superpowers:executing-plans for inline execution.

**Goal** Give players two ways to finish the same room with different true facts available for the next world.

**Architecture** Add one compositional two-valve program to the existing routing grammar. Select it from verified recent routing history. Prove both paths through real engine operations and successor generation. Report repeated interaction sequences with the existing offline tool.

**Tech Stack** Native JavaScript modules, Node tests, HTTP and isolated headless gameplay checks.

**Spec** [One press, two futures](../specs/2026-12-04-split-cycle-design.md)

## Global Constraints

Preserve the original game and tutorial, existing rooms and backward-compatible history, two languages, art bounds, 128-attempt cap and mechanic acceptance. No remote or paid provider requests. Follow ordinary model design and fallback rules. Leave user data intact.

## Review Focus

- Both finishes must require the incoming fact and yield distinct legal resources for another room.
- A player must be able to understand each route, close an open valve and return to the press.
- The extra program must not starve selected contracts, particularly zero resources, timers, resets or crossings.
- Different device names and positions alone must not change the measured interaction sequence.

### Task 1: Two verified outcomes from the same puzzle

**Files** Add app/game/puzzle-press.mjs and test/puzzle-press.test.mjs. Integrate app/game/puzzle-synthesis.mjs, app/game/puzzle-quality.mjs, app/server/provider.mjs, scripts/verify-puzzles.mjs, scripts/verify-gameplay-ui.mjs and both READMEs.

**Interfaces** Select the new program via synthesizePuzzle with a recent routing challenge. It uses ordinary version-1 devices and binary states. The diagnostics count distinct operation sequences ignoring walking, literal IDs and custom artwork names.

- [ ] Write a repeat-routing test, replay both paths by moving to each device and operating via advance, and verify that an early second press fails. Run node --test test/puzzle-press.test.mjs against the previous version and observe failures.
- [ ] Compose a program with mutually exclusive valves, two press operations and an optional cooling step. Add exact bilingual text and preserve recovery for incompatible inputs.
- [ ] Exercise both paths through compilation, memory, causal proof and a checked successor. Use the test UI to play both branches. Count distinct non-movement interactions and replay the two 20-room seeds.
- [ ] Update both guides with observed evidence. Run full node --test, commit and request a final whole-branch review.
