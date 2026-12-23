# Procedural layouts and walking variety

> **For agentic workers:** Use superpowers:executing-plans for inline execution.

**Goal** Vary the way a player travels through a generated room while preserving the causal role of the carried fact.

**Architecture** One deterministic geometry module serves the compiler, procedural synthesizer and model guide. The ordinary rule harness retains the final decision. Count layouts and walks separately in offline verification.

**Tech Stack** Native Node modules and tests, existing engine, HTTP harness and headless game verifier.

**Spec** [A different trip](../specs/2026-12-04-world-layouts-design.md)

## Global Constraints

Preserve existing rooms and their saves, the main tutorial, old layout names and explicit coordinates. Keep both languages. No paid model, new dependency, raw player text or arbitrary model-authored terrain. Keep the existing 128 candidate bound and all quality gates.

## Review Focus

- A generated slot may isolate another device or force crossing a closed canal.
- The model must see the exact grid and valid coordinates the compiler uses, including after a patch.
- Existing coordinate-bearing programs and saved rooms must retain their rules.
- Timers and memory necessity must still pass real replay. Layout variety cannot satisfy mechanic novelty.
- Metrics must ignore object order and exclude rejected samples.

### Task 1: Give each generated world its own route

**Files** Add app/game/puzzle-layout.mjs and test/puzzle-layout.test.mjs. Integrate app/game/puzzle-{program,synthesis,generator}.mjs, app/server/provider.mjs, scripts/verify-puzzles.mjs, the relevant acceptance and generation tests, app/web/ui.mjs, scripts/verify-gameplay-ui.mjs and both guides.

**Interfaces** A layout is a grid and six ordered legal slots computed from its name, index, seed and carried fact. Legacy names retain their grid and default slots. Documents containing an explicit at coordinate still use it. The diagnostic report counts distinct terrain grids, unordered occupied device sites and solved movement sequences.

- [ ] Run the new tests against the old compiler and verifier. Expect the new floor plans, model brief and diversity counts to be absent.
- [ ] Build a finite deterministic layout generator. Test six occupied sites across different seeds, fact types, no dry bypass, reachability of near and far tools and compatibility with legacy programs.
- [ ] Have offline design use these slots and keep bank roles. Include matching terrain in the model brief, exercise the prompt and compiler with a simulated provider, and keep all replay checks intact.
- [ ] Preserve the arrival warning on moving paths for the new floor plans. Test the actual color of the warning before and during a late walk.
- [ ] Run node scripts/verify-puzzles.mjs --count=20 --seed=20261204 and compare with the saved baseline. Run the normal seed and browser regressions. Publish observed counts and limitations in the guides.
- [ ] Run node --test, commit the verified change and review the branch before integration.
