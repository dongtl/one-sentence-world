# Puzzle director v0.8.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace repetitive template tweaking in the shipped game with model-authored puzzle programs, evidence-based variety/difficulty checks, diverse honest fallback, and inspectable per-room records.

**Architecture:** Shared browser/Node modules compile bounded puzzle programs and analyze real reachable engine states. The director/history gives the model challenge targets, independent quality review gates delivery, and server logging records actual proposals and outcomes. The browser requests the new path and independently verifies delivery before saving.

**Tech Stack:** Node.js >=22, native ESM/HTTP/Canvas/Web Audio, existing JSON model adapter, no runtime npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-03-puzzle-director-v080-design.md`

## Global Constraints

- `qualityVersion: 1` is opt-in over protocol 2; shipped frontend uses it. Old protocol-1/2 clients and existing format-2/0.6 saves stay readable.
- Never clear/overwrite player progress to enable this feature. The main `.env` is not copied, modified, logged or committed. HiveScope is untouched. No computer-use.
- Existing engine limits remain: 9 fields, 14 total objects, 4 actions per object, at most 2 timers and 3 recipes; programs have at most 6 active devices.
- Quality graph limit is 16,000 actual states. Incomplete exploration cannot establish negative conclusions or acceptable quality.
- Keep 20 compact bounded mechanic history entries, retain the existing 6 exact recent signatures, and enforce the 64,000-byte request limit.
- Model source requires actual accepted model design/drawing; offline results remain offline. No executable generated code, external artwork or new runtime dependencies.
- Bilingual UI/docs; original audio toggles and local-only speech behavior remain. Published version 0.8.0 retains Dong/PolyForm Noncommercial licensing.

## Review Focus

- State-graph choices may be walking/no-op/irrelevant decoys; require engine-backed consequential evidence, meaningful resource/order/timing effects and reject the old two-operation chain (Task 1).
- Fingerprints may be gamed by reordering conditions/fields/devices or adding unreachable decoration; test invariance and independent strategy/profile checks (Tasks 1–2).
- Arbitrary carried ids, false/zero facts, aliases and late-game index values may collide or make impossible defaults; compile and replay these with real engine tests (Task 2).
- A model or stale server may return valid old rooms with forged quality/source labels; new delivery must pass independent browser checks and failure must preserve the current save (Tasks 3–4).
- Logs/history/export may leak settings, exceed input bounds, or cause migration writes on load; use whitelisting, bounded data and owned-profile/temporary-directory tests (Tasks 3–4).

---

### Task 1: Reachability evidence, canonical variety and director history

**Files:** Create `app/game/puzzle-quality.mjs`, `test/puzzle-quality.test.mjs`.

**Interfaces:** `readPuzzleHistory(input)` returns at most 20 validated compact entries; `puzzleTarget({index,seed,history})` returns bounded target tier/tags; `analyzePuzzle(room, fact, solution, {maxStates})` returns exhaustive state/decision/mechanism/strategy evidence; `reviewPuzzle(room,fact,solution,{history,target,maxStates})` rejects insufficient/repeated/unknown quality and returns a bounded serializable proof; `puzzleHistoryEntry(proof, brief)` creates the compact accepted record.

- [x] Write failing real-engine tests for the known checker/latch + 1-power-cost variant, actual resource/routing choices, timer use, unreachable decoration, JSON/id/layout invariance, repeated mechanics and incomplete graph budgets.
- [x] Run `node --test test/puzzle-quality.test.mjs`; expected new quality assertions fail.
- [x] Implement actual graph exploration, backward reachability, invariant used-rule fingerprints, strategy/profile evidence and bounded history/director targets.
- [x] Run the focused tests and `npm.cmd run verify`; expected green. Commit and record Task 1.

### Task 2: Safe open puzzle-program compiler and procedural synthesis

**Files:** Create `app/game/puzzle-program.mjs`, `app/game/puzzle-synthesis.mjs`, `test/puzzle-program.test.mjs`, `test/puzzle-synthesis.test.mjs`.

**Interfaces:** `compilePuzzle(program,{index,seed,remembered,library})` returns `{room,briefs,brief,program}` with bilingual text and identity-preserving bindings; `synthesizePuzzle({index,seed,remembered,library,history,target,attempt})` returns a declarative program. Consumes Task 1 quality review; no hand-authored solution array is accepted or supplied to the player.

- [x] Write failing compiler tests for malformed/oversized/unsafe programs, carried alias collisions, all supported carry values including false/zero, outgoing fact identity/appearance and bilingual text. Add a continuous 20-room synthesis test requiring actual choices, multiple mechanic profiles, no recent repeats and real no-memory replay evidence.
- [x] Run both test files; expected missing-feature failures before implementation.
- [x] Implement bounded compilation and compositional constraint sampling across resource, routing, conversion, order and timing primitives. Run proposals through the real solver/quality checker, not self-reported metrics.
- [x] Run focused tests and `npm.cmd run verify`; expected green. Commit and record Task 2.

### Task 3: Real model program generation, quality delivery and durable diagnostics

**Files:** Create `app/game/puzzle-generator.mjs`, `app/server/generation-log.mjs`, `test/puzzle-generation.test.mjs`, `test/generation-log.test.mjs`; modify `app/game/harness.mjs`, `app/game/generation-team.mjs`, `app/server/provider.mjs`, `server.mjs`.

**Interfaces:** `generateRoom` accepts optional `{qualityVersion:1,history}` and emits real design/rules/quality/art/fallback stages; accepted results contain verified `quality`, `brief`, bounded diagnostic artifacts and honest provenance. Provider `planPuzzle(context,signal)` submits a free bounded program with no fixed reference room; old `design/draft` stay compatible. `createGenerationLogger({directory,...limits})` writes a whitelisted rotating record, never credentials. CLI-only optional env loading preserves supplied env; health identifies generation capability.

- [x] Write failing tests for accepted model programs, repair after quality rejection, actual required art, dishonest copies/quality flags, new/legacy request validation and fallback. Add logger redaction, rotation and failure-isolation tests using temporary directories.
- [x] Run new test files; expected missing new-path behavior.
- [x] Implement model-program orchestration with bounded retries/budget, reuse drawing validation, enforce the new quality path, add whitelisted server records and safe CLI env loading. Do not anchor new designs to an offline example.
- [x] Run all tests and core demo; expected green. Commit and record Task 3.

### Task 4: Browser adoption, auditable design display, continuous acceptance and release

**Files:** Modify `app/web/ui.mjs`, `app/web/progression.mjs`, `app/web/saves.mjs`, `app/game/i18n.mjs`, `index.html`, `style.css`, both READMEs, package files and browser checks; add `scripts/verify-puzzles.mjs`, `docs/releases/0.8.0.md`, targeted progression/save/browser tests.

**Interfaces:** Browser requests `qualityVersion:1`; independently reviews returned rules/quality/replay before updating save/history. Detail panel displays actual challenge/quality/source and exports sanitized current-run diagnostics. `npm run verify:puzzles` produces offline/live continuous-room evidence with per-room sources and quality; offline never counts as a model success.

- [x] Write failing adoption/save tests and owned-browser checks for old-save no-write load, new requests/history, forged acceptance, canceled/failed generation preserving progress, bilingual challenge/quality/export and 1440/390/320 layouts with audio intact.
- [x] Implement the thin UI/persistence integration and documentation. Release tests must use actual source labels and report all failures/fallbacks.
- [x] Run full tests, demo, owned gameplay/audio/browser checks and a continuous 20-room offline proof. Run a continuous live-model chain, recording every source, rule program, rejection and measured challenge; fix substantive failures before release. Do not claim subjective fun is proven.
- [ ] Commit, request one independent whole-branch review with the spec and real run evidence, resolve Important findings with reproducing tests, integrate only after verification, preserve main configuration and player origins, and report limits candidly.
