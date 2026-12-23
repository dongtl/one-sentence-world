# One reset, two finishes

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a real in-room memory decision change both the route and the available exit facts.

**Architecture:** Add an occasional automatic reset grammar using ordinary device operations. A reusable bounded analysis replays a water and a charge win after one real reset. Surface the evidence in the bilingual choice flow. Keep old mode contracts and existing fallback budgets.

**Tech Stack:** Node ES modules, node:test and isolated offline UI fixtures.

**Spec:** [A one-sentence choice at the tide lock](../specs/2026-12-23-after-activation-design.md)

## Global Constraints

Existing version 2 saves, themes, the one-fact rule, manual challenges and solver limits remain intact. No network models or personal browsers. Reject a win without memory. Preserve the fallback path when new proposals do not fit the room history.

## Review Focus

- From one real state after activation, each resource must independently work with just one reset. The operation sequence and reserves at the exit must differ. Verify no ordinary action, extra restore or zero-valued default can counterfeit the incoming fact.
- Check bounded search, first-match devices, stuck states, post-exit manipulation and whether displayed outcomes follow actual replay. Unverified, old and model-authored rooms must not receive misleading claims.
- Check manual and first-time rooms, historical rejection, proposal frequency, and the distinction between a bad room and a real network interruption.
- Consider whether the player can understand the choice in either language on compact screens without the UI giving away the procedure.

### Task 1: Build and validate a playable fork

**Files:** app/game puzzle generation and rules, app/server/provider.mjs, app/web/ui.mjs and progression.mjs, test, scripts, bilingual READMEs, versions.

**Interfaces:** No save or provider schema migration. Compute consequences from the room and its current values. Keep resources mutable and do not grant permanent privileges.

- [ ] Reproduce the one-way outcome in real campaigns and a false connection notice. Write failing tests and run them before changes.
- [ ] Implement two real routes, bounded verification and language-aware choice previews. Test model guidance, offline fallback and no-memory counterexamples.
- [ ] Replay the same 18 campaigns, independent saves and both paths. Verify desktop and compact views in all three themes and both languages.
- [ ] Document measured effects and tradeoffs. Commit only the tested scope, run the full suite and complete one final independent review before integration.
