# Memory impact implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the carried amount necessary in new automatically selected resource rooms and show the player where it matters.

**Architecture:** Derive the stricter rule from the advertised resource challenge. Use the existing solver with and without the incoming fact. Reuse ordinary device prerequisites and provide actual solver feedback to the model.

**Tech Stack:** Node ES modules and node:test, offline profiles and mock model providers.

**Spec:** [Give carried water and charge a real job](../specs/2026-12-23-memory-impact-design.md)

## Global Constraints

No changes to existing save and program formats, manual contracts, device facts, one-fact resets or theme options. Bilingual copy. No real model requests or personal browsers. Preserve the existing four model design attempts and 128 procedural candidates.

## Review Focus

- A win after rebuilding the expected value, even through a reset, must be caught when replaying the original solution would fail.
- New false and zero-valued starts must still support the promised challenge, meaningful choices and valid recovery.
- The browser must not trust a server's claim that the carried fact is required. Old rooms and explicit modes must remain playable.
- Repair evidence must describe the actual bypass without exposing player input or confusing it with the original winning play.
- Check longer campaigns for repetition, expensive fallback loops, misleading device text and lost choice.

### Task 1: Use and prove the incoming amount

**Files:** app/game/harness.mjs, app/game/puzzle-generator.mjs, app/game/puzzle-synthesis.mjs, app/game/puzzle-crossing.mjs, app/game/puzzle-routing.mjs, app/web/progression.mjs, app/server/provider.mjs, tests, offline benchmark, READMEs and package versions.

**Interfaces:** Keep ordinary compiled rules and bounded diagnostic fields. Derive strict verification from the existing automatic fact route at both trust boundaries.

- [ ] Reproduce the 31 versus 37 step crossing and the empty battery reversal. Run `node --test test/memory-impact.test.mjs` before the implementation. Expect failure on the alternate win.
- [ ] Make the resource-dependent moves clear and protect them with prerequisites. Exercise new, manual and legacy cases including mock repair, browser rejection and cancellation. Expect all focused checks to pass.
- [ ] Replay the same eighteen 20-room campaigns with paired inputs. Compare impact and visit patterns. Inspect both languages and three themes in isolated tests.
- [ ] Update documentation with tradeoffs, commit the tested scope, run `node --test`, complete one branch review and integrate after green checks.
