# Two meaningful reset choices

**Spec** docs/superpowers/specs/2026-12-24-relay-reset-design.md

**Architecture** Expand bounded station pairs into the game's ordinary state machine. Use the existing replay, reset cards, solver, walking preview, save checks and timed controls. A small bilingual strip follows the current action.

## Global Constraints

Isolated checkout and storage. Offline generation and mock models only. Do not change personal files, shared sessions or other projects.

## Review Focus

- Exercise ordinary automatic power history, specialist and manual offers, client validation and simulated model repairs. Watch for starvation and repetition.
- Prove both reset choices, floor and timer reachability, retries from missed shots, exact turns and rewards, no memory-free bypass or retained album shortcut. Check that the helper verifies the actual rules on reload.
- Check that the clock and suggested shots respect movement. Check keyboard and touch visibility, feedback and bilingual play on narrow screens.

## Task 1. Comet photography and the timed reset

- [ ] Measure repeated jobs and directly winnable resets. Write a failing regression from a real charge history and a model revision fixture.
- [ ] Implement the history preference, program, in-game recognition and mutual server/client rejection. Cover timing, retries, both rewards, counterfactual starts, old saves and all offered pairs.
- [ ] Reproduce the narrow display and guide problems using a disposable headless test, then integrate the demo, guide, artwork, previews and mobile fix. Document both languages.
- [ ] Compare new and original campaigns, update the release metadata and check the whole suite. Perform a final independent review before integrating.
