# Swarm rebuilding core implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement task-by-task. Root implements inline; one fresh final whole-branch review.

**Goal:** Run a verifiable construction puzzle through real collaborating model agents, while preserving classic gameplay and HiveScope's read-only boundary.

**Architecture:** A pure construction-world reducer owns resources, turns, one-fact resets and victory. A game-scoped agent runtime owns private conversations, delegation, artifact sharing, tool receipts and bounded work. Agents submit plans; only the player/controller can approve construction and reset. Models never mutate world JSON directly.

**Tech Stack:** Existing dependency-free JavaScript/Node>=22, current configured Chat Completions provider, no HiveScope imports or executions. Core demo first; pen.dev/frontend remain the next phase.

**Spec:** docs/superpowers/specs/2026-12-03-swarm-rebuild-design.md (user explicitly approved core demo after choosing current-world command gameplay and mission-based construction).

## Global Constraints

- HiveScope is read-only: no execution, imports, tests, credential reads or modifications.
- Keep classic APIs/browser/saves intact. New mode has independent state schema. Copyright Dong and existing noncommercial terms.
- Greenhouse: material3/power3/water0; repair pump/lamp each costs2 material; fill costs1 power and sets water3; grow costs2 power with water3+repaired lamp. Max8 construction rounds, max2 compatible start-state operations per round.
- Truthful reset retains exactly one current water/power0..3 or pump/lamp/bloom0/1 fact. Materials cannot survive; success locks the task. No-reset solution must be impossible; two documented reset routes must work with different bonuses.
- Agent work never consumes game turns. Max5 logical agents, max2 model calls concurrently, max12 calls per directive,90s active job limit. No shell/filesystem or arbitrary generated code tools.
- World changes and human intent versions invalidate affected plans/late submissions. Committed operations and duplicate receipts survive snapshot restore; private model conversations/raw directive are not saved in public diagnostics.
- Do not claim fake fixtures or deterministic recovery as actual model success.

## Review Focus

- Two same-round repairs overspend3 material or read a state another operation just created: Task1 atomic-batch and shared-start tests.
- A retained fact is forged/stale/combined, or success on the eighth round misclassified: Task1 truth/version/edge tests.
- A worker reads another's private context, submits a stale artifact, self-approves a plan, or executes before player approval: Task2 scope/ownership/version tests.
- Cancellation, global call budget, queued work and intent revision race with an in-flight response: Task2 delayed provider tests.
- Model output uses unsupported tools or malformed JSON, or fails to produce a useful plan: Task3 provider/protocol tests and honest live reports, no fabricated recovery.

### Task 1: Construction world and player transaction controller

**Files:** create app/swarm/world.mjs, app/swarm/plans.mjs, app/swarm/controller.mjs; test/swarm-world.test.mjs.

**Interfaces:** createWorld({id?}) and readWorld(data); applyRound(world,operations,{worldId,revision}) -> new immutable world/result; captureMemory(world,field) and resetWorld(world,fact,{id?}); solveWorld(world,{allowReset,maxStates}) distinguishes budget from exhaustive unsolved; simulatePlan(world,{steps,memory?,afterReset?}) -> authoritative trace, score, dependencies and human reset boundary. WorldController owns state, plan approval, execute-next-round, manual reset and idempotent command receipts; snapshot/restore only valid committed data.

- [x] Write failing tests: documented water/pump routes and different bonuses; no-reset exhaustive search; atomic overspend and same-start requirements; two repairs cannot race; invalid actions do not consume a turn; success-before-failure at turn8; false/stale/combined memory and banned material; one retained field; wrong memory recoverable; snapshot/duplicate-command does not roll state back; stale plan rejected.
- [x] Run `node --test test/swarm-world.test.mjs` and observe failures.
- [x] Implement pure bounded world/actions, plan simulation and controller. Derive costs and truth from registered rules, never from model-supplied numbers. End-round/reset have explicit distinct semantics.
- [x] Run focused and full `node --test`; commit task deliverable.

### Task 2: Real game-scoped collaboration and controlled tools

**Files:** create app/swarm/runtime.mjs, app/swarm/tools.mjs (or focused artifacts module if needed), test/swarm-runtime.test.mjs, test/helpers/swarm-provider.mjs.

**Interfaces:** SwarmRuntime({controller,provider,limits,onEvent}) exposes runDirective({text,priority,signal}), inspect(public), revise/cancel and an internal scoped tool dispatcher. Provider.agentTurn({agent,goal,history,observation,tools},signal) returns bounded {actions:[{tool,args}],status:continue|yield|done}. Each member gets its own real role-delimited history. Tool receipts bind agent/task/attempt/world/goal versions. Artifacts are versioned and shared explicitly; accepted plans require independent actual simulation and a peer review before player approval. Coordinator can delegate/request help dynamically; members can share observations and seek review, not just occupy fixed pipeline stages.

- [x] Add failing fixture-provider tests that inspect distinct agent contexts and exercise model-directed delegation, actual tool simulation, failed draft/local revision, explicit handoff and peer review.
- [x] Pin resource/cardinality/budget limits, cancellation while provider pending, stale response after new world/goal, unknown tool/extra args, unshared artifact access, self-review rejection, no world changes before explicit controller action, and projection excluding raw directive/private histories.
- [x] Implement tools: observe, catalogue, delegate, inspect/share artifact, request_help, simulate, propose/revise plan, peer review and finish/yield. Derive plan dependencies and invalidate/recheck at current-world approval; keep unrelated observations/materials instead of whole-job rewrites. No privileged execution tools are exposed to unapproved agents.
- [x] Run `node --test test/swarm-world.test.mjs test/swarm-runtime.test.mjs`, then full suite; commit.

### Task 3: Configured model adapter and reproducible core demo

**Files:** modify app/server/provider.mjs to add an isolated agentTurn entry; create scripts/swarm-core-demo.mjs, scripts/verify-swarm-model.mjs if separation helps; extend provider tests; update package.json and bilingual READMEs; docs/releases/swarm-core.md.

**Interfaces:** Agent turns use actual separate conversations and strict JSON action envelopes when native function calling is not used. Existing model configuration remains; load main .env in memory via OSW_MODEL_ENV_FILE for live worktree checks, never copy or print it. Demo controller explicitly plays the human approval/reset part and executes the model's submitted plan without filling missing steps from a template.

- [x] Write failing adapter tests: role/history isolation, bounded valid envelope, malformed/unknown action handling, original planner/API behavior unchanged. Make public reports identify fixture/model mode and actual calls/delegation/plan/repair outcomes.
- [x] Implement offline core demonstration with explicitly scripted fixtures, plus opt-in real-model checks for backup-power and preserve-pump priorities. The live runs must author different valid memory strategies, demonstrate real delegation and artifact handoff/peer review, then execute the accepted plans through the engine. Failure remains failure, no model-labeled fallback.
- [x] Verify core routes, full unit suite, existing browser/audio checks appropriate to provider compatibility; run at most a bounded pair of live directives and use failed receipts for targeted corrections. Further live attempts require a new change/identified concern and retain every failure.
- [x] Document actual evidence, launch commands, privacy/limits, human-only actions, and that UI/pen.dev is the next phase; commit.
- [x] One fresh whole-branch review; grade findings by player effect, one RED→GREEN fix pass and full suite. Preserve evidence/ledger, integrate under existing authorization. Do not touch HiveScope.
