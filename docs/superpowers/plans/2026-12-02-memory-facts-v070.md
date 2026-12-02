# Memory Facts v0.7 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the playable one-fact loop from water/power to observable binary device states, preserving object identity and proving each generated room can produce the next fact.

**Architecture:** Keep the shared deterministic engine and bounded JSON room rules. Add versioned fact definitions and tokens, route protocol-1 requests through the original planner, and use a new generic planner for protocol-2 rooms. Extract browser-save handling into a pure module so migration and failure behavior can be tested without a DOM.

**Tech Stack:** JavaScript ESM; Node.js >=22; native node:test, HTTP and fetch; HTML/CSS/Canvas; pen.dev MCP; no added runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-02-memory-facts-v070-design.md` (approved by the user on 2026-12-02 with “继续推进”).

## Global Constraints

- 支持现有 0..3 资源值，以及 0/1 的装置状态。
- 每间房最多 4 个可选定义：水、电以及至多两个装置状态。继承的装置事实占一个名额。
- 新增布尔字段仍计入现有最多 9 个状态字段的预算，不能借事实元数据突破上限。
- 保留地图高度 4..11、宽度 5..13、最多 14 个对象、每房最多 3 个自定义配方、每状态 1..10 个图层、本局最近 12 个配方、搜索最多 16000 个状态。
- 保持现有单项至多两次、总计 52 秒的模型生成预算；请求最多 64000 字节，服务端模型生成请求槽位最多 2；单次请求内部素材仍可按现有流程并行，不增加无界重试。
- 无版本号或版本 1 的请求继续采用 v0.6 水电事实、旧题型枚举、draftPlan 分支及浮桥新/复用排期。
- 协议 2 只在第 1 个生成房间的满水/满电选择保留原浮桥/配电室教学分支；其他使用通用计划。
- 一次只叠加一条事实；二值事实保留同一对象身份、属性和画法；位置与其他动态状态不继承。
- 中文/英文、桌面/390px/320px、同源浏览器存档继续有效；不使用 computer use，不读取用户实际浏览器存档。
- 原始内容、Dong 署名、PolyForm Noncommercial 1.0.0、敏感文件忽略规则与来源说明保持有效；HiveScope 和其他项目不执行、不修改。

## Review Focus

1. 多个同种设备绑定不同布尔字段时，各自的图像与可选事实必须读自己的字段；测试归 Task 1/6。
2. 继承配方从最近 12 个库条目淘汰时，事实载体仍能恢复自己的原画法且不突破每房 3 配方上限；测试归 Task 1/3。
3. 已存在不同内容的旧版备份或发生配额/权限错误时，不覆盖该备份与待迁移原文；测试归 Task 4。
4. 输入接近 64000 字节、包含原型键或伪装成规范句的指令时，安全拒绝、保持进度，不把上下文当系统指令；测试归 Task 1/3/6。
5. 取消预览或全部生成尝试失败后，关卡序号、原事实、旧存档和温室返回点保持原值；断连后若离线验收通过，则只提交一次并标明来源；测试归 Task 4/6。

---

## File and interface map

New modules: `app/game/facts.mjs` (bounded definitions/tokens/binding), `app/game/state.mjs` (pure state snapshot validation), `app/game/generic-rooms.mjs` (offline generic room construction), `app/web/saves.mjs` (load/migrate/persist), `app/web/progression.mjs` (transactional generation/verification/transition), `test/helpers/facts-fixtures.mjs` (small authored fixtures).

Existing integration points: `schema.mjs`, `engine.mjs`, `memory.mjs`, `rooms.mjs`, `harness.mjs`, `generation-team.mjs`, `i18n.mjs`, `provider.mjs`, `server.mjs`, `presentation.mjs`, `visuals.mjs`, `ui.mjs`, `index.html`, `style.css`. Keep their unrelated behavior in place.

Shared public names (define in Task 1, use consistently):

- `MemoryDefinition = {id, subjectId, property, field, objectId, type, max, label, statements}`. Identifiers use the current <=24-character restricted grammar. `objectId` is null only for the legacy/global water and power resources. `label` is 1..28 characters; `statements` has exactly max+1 distinct canonical sentences, each 1..120 characters. English canonical text is supplied through the room dictionary, with an additional <=240-character bound for fact sentences. `type` is `resource` or `boolean`; resource definitions are only the existing water/power fields with max 3, and boolean definitions require max 1.
- `FactTokenV2 = {version:2, definition:MemoryDefinition, value, sourceRoomId, subject, translations}`. `subject` is null for global resources or `{kind,label,recipe?}` for a binary device; custom `recipe` is a full bounded original recipe, not only a cache key. `translations.en` contains only token text translations. No location, other state values or action history is captured.
- `room.schemaVersion:2`, optional `room.memoryFacts:MemoryDefinition[]`, and optional `object.stateField` for explicit binary visual binding. Legacy rooms without metadata keep their original normalized shape. stateField must name a max-1 field; binary custom drawings require `visualWhen` to be exactly `[[stateField,'=',1]]`. The fixed greenhouse's binary candidates are gated by current.won in listMemoryFacts and captureFact; this is not extra save/discovery state.
- `GenerationRequest = {protocolVersion?:1|2,index,seed,remembered,recent?,library?}`. `remembered` is the original `{field,value}` for version 1 or a FactTokenV2 for version 2. Existing optional defaults remain.
- `GenerationPlan = {technique,assetMode,generic,requireNewAsset}`. Only generic plans use `technique:'generated'`; old plans keep the old enum. New fact/object identifiers are assigned a deterministic seed/index namespace before publication; incoming identifiers and field/object bindings are reserved and never reused for a different property.
- `FactProof = {carried,next,difference}`. `carried` identifies the actual incoming binding. `next` identifies a distinct binary definition, final value and first actual change step in the proven solution; it is null for the retained first water/power teaching routes, which have no generic-room outbound requirement. `difference` retains the current actual with/without-memory comparison.

### Task 1: Typed facts, state snapshots and a single-fact engine

**Files:** Create `app/game/facts.mjs`, `app/game/state.mjs`, `test/facts.test.mjs`, `test/helpers/facts-fixtures.mjs`; modify `app/game/schema.mjs`, `app/game/engine.mjs`, `app/game/memory.mjs`, `app/game/i18n.mjs`.

**Interfaces:** `normalizeMemoryDefinitions(room)->MemoryDefinition[]`; `listMemoryFacts(room,state)->FactTokenV2[]`; `captureFact(room,state,id)->FactTokenV2`; `bindFact(room,fact)->{field,value,definition}`; `factSentence(fact,locale,room?)->string`; `assertInheritance(room,token)->binding`; `readState(room,candidate)->state|null`. `validateCarriedFact` accepts both shapes but preserves the original version-1 return shape. Existing readLocalMemory/verifyPhraseFact retain their signatures for version 1; add `readRoomMemory(phrase,room,state)->FactTokenV2` for local canonical sentences. Fact helpers consume validated rooms; schema owns validation of embedded recipes using the existing asset validator, avoiding a facts/schema import cycle.

- [ ] **Step 1 — Write red tests.** Authored fixtures contain two plant objects bound to independent fields, an incoming binary value 0, and a custom recipe token; include these assertions:

```js
assert.deepEqual(validateCarriedFact({field:'water',value:3}), {field:'water',value:3});
assert.equal(captureFact(room, current, 'flower_bloom').value, 1);
assert.throws(() => captureFact(room, current, 'missing'));
assert.equal(restoreFact(room, current, flowerFact).values.power, room.fields.power.start);
assert.equal(restoreFact(room, current, flowerFact).values.bloom, 1);
assert.throws(() => assertInheritance(replacedObjectRoom, flowerFact));
assert.throws(() => validateRoom(fiveDefinitionRoom));
```

Also test wrong current value, unknown/timer-bound fields, max mismatch, duplicate definitions/subjects, array length mismatch, prototype keys, falsely claimed resource type, oversized token text, out-of-bounds embedded recipe, English canonical statements, ambiguous/multiple facts, and inherited recipe survival without a library entry.
- [ ] **Step 2 — Run red.** `node --test test/facts.test.mjs`; expected missing module/export or explicit unsupported-fact failures, with no unrelated baseline failures.
- [ ] **Step 3 — Implement the interfaces.** Validate optional metadata after ordinary room objects/fields are normalized. Enforce max 4 definitions, valid binary object/display binding, bounded recipes and statements. Token binding must find the same definition/subject/property and unchanged source field/object identity in the destination. `makeState` overlays one resolved field; `restoreFact` checks the current value, then rebuilds defaults with only that field. Solver restore actions enumerate only currently available declared facts; default maxStates remains 16000. Extract the existing snapshot checks into state.mjs and keep legacy read behavior compatible. Extend roomTexts to include definition labels/statements and use existing translations for token English. Do not infer a plant from an arbitrary old room's field name.
- [ ] **Step 4 — Run green.** `node --test test/facts.test.mjs test/core.test.mjs test/i18n.test.mjs`; then `npm.cmd run verify`. Expected all prior 23 tests and new cases pass.
- [ ] **Step 5 — Commit.** Stage only this task's paths; `git diff --cached --check`; commit `feat: add bounded typed memory facts`.

### Task 2: Versioned planning, flower route and repeatable fact-chain core demo

**Files:** Create `app/game/generic-rooms.mjs`, `test/fact-chain.test.mjs`; modify `app/game/rooms.mjs`, `scripts/core-demo.mjs`, fixture helper.

**Interfaces:** `generationPlan(request)->GenerationPlan`; `buildGenericDraft({index,seed,remembered,attempt=0,library={}})->room`. Use Task 1 listMemoryFacts/captureFact, including their greenhouse gate. Existing buildDraft/draftPlan/openingBranch remain the legacy construction interfaces.

- [ ] **Step 1 — Write red tests.** Verify full-water/full-power first v2 plans stay bridge/switchyard, first flower and later v2 resource plans are generated even at indices 4/8, and no-version requests retain old schedules. For flower true, flower false and another object's unlocked true/false, assert identity and recipe are unchanged, replay wins, at least two distinct devices are used, and a different binary definition changes during the solution and can be captured at victory. Assert an in-room reset discards the prior entry fact when another fact is chosen. Run a deterministic 20-room offline chain using the new outgoing fact and recent-6 signatures, checking that identity continues and deduplication does not immediately exhaust the fallback variants.
- [ ] **Step 2 — Run red.** `node --test test/fact-chain.test.mjs`; expected unavailable generic planner/construction or missing chain behavior.
- [ ] **Step 3 — Implement the offline builders and demo.** Keep two resource fields. Reserve the incoming binary field/object identity and include its unmodified visual descriptor. For the first flower example, combine pollen fan -> pollination lock, with bloom participating in the actual conditions and a new fan recipe. For other supported values, use clearly labelled offline combinations with value-appropriate conditions and a distinct outgoing lock/state. All new fields count toward 9; carried recipes count toward 3. Use seed/index-derived new fact/subject IDs to avoid identity reuse. Known greenhouse adds bloom only at the won selection stage; arbitrary old rooms get water/power only.
- [ ] **Step 4 — Run green and demo.** `node --test test/fact-chain.test.mjs test/core.test.mjs`; `npm.cmd run demo`. Demo must solve greenhouse -> carry bloom -> solve flower room -> capture its new state -> solve another room and show actual without-memory failure. Keep the existing water/power demo checks.
- [ ] **Step 5 — Commit.** Commit scoped changes as `feat: add generic rooms with a continuing fact chain`.

### Task 3: Harness proofs, model adapter and protocol-compatible APIs

**Files:** Modify `app/game/harness.mjs`, `app/game/generation-team.mjs`, `app/server/provider.mjs`, `server.mjs`; create `test/fact-generation.test.mjs`; extend `test/http.test.mjs`, `test/assets.test.mjs`.

**Interfaces:** Preserve `generateRoom(request,{provider,onProgress,signal})`. Extend checkDraft's existing options object with `protocolVersion=1` while preserving its other defaults and positional arguments. Return existing level fields plus `protocolVersion`, `factProof`, `provenance:{model,promptVersion,source}` for v2, with promptVersion `memory-facts-v1`. `assetProof.mode` additionally supports carried only for an inherited recipe. New parser method `parseFact({phrase,definitions,observed},signal?)->{id,value}|{unsupported:true}`; old provider.parse remains. `/api/memory` v2 consumes `{protocolVersion:2,phrase,room,current}` and returns `{fact,source}`; `/api/next` consumes GenerationRequest; version 1 shapes/outputs remain usable. Explicitly reject generated rooms/new fact metadata in version-1 generation rather than returning a shape the old client cannot understand.

- [ ] **Step 1 — Write red tests with fake providers.** Test a correct generic draft/new drawing; reject altered/missing incoming object, modified value, bogus visual binding, no second device, no outgoing changed boolean, unsolved/no-effect/budget-limited draft, copied layout after renaming object/field identifiers, missing English, and invalid drawings. Confirm repair feedback returns the actual failed draft/reason and per-item retries preserve accepted art. Assert a carried read-only custom object needs no interaction, yet still has the exact recipe if absent from the library. Test version-1 endpoints, v2 canonical/local parsing, wrong snapshot values, ambiguous model parse, unsupported versions, 64001-byte rejection and hostile text passed as data. Disconnect a streaming request and verify cancellation.
- [ ] **Step 2 — Run red.** `node --test test/fact-generation.test.mjs test/http.test.mjs test/assets.test.mjs`; expect explicit missing v2 proof/API support.
- [ ] **Step 3 — Implement the contract.** Use generationPlan everywhere. Check inheritance before BFS; preserve actual defaults for the counterfactual and distinguish budget from unsolved. Require a witnessed changed outgoing binary definition for every generic room and return FactProof. Normalize non-semantic object/temporary-field names in mechanical signatures without attempting general equivalence proving. Separate carried art from newly drawn/reused interaction proofs. Model prompts include the JSON contract and locked incoming descriptor, use own examples for format without requiring sample coordinates, and explicitly exclude replicating existing game characters/logos/levels/text. Complete English with the existing translator including memory text; carry token subset translations with it. Enforce 2 attempts, 52 seconds, bounded failure reasons, existing HTTP limits/concurrency, and no secret/user-input logging. On all model failures use the same generic offline validation, with truthful source/provenance.
- [ ] **Step 4 — Run green.** Run the red command, `npm.cmd run demo`, `npm.cmd run verify`. All valid v2 fixtures must satisfy independent replay, not only trust returned proof fields. The server must serve the new game modules through its existing whitelist and continue blocking server modules/.env.
- [ ] **Step 5 — Commit.** Commit `feat: verify fact inheritance and expose versioned generation APIs`.

### Task 4: Save migration without losing the original run

**Files:** Create `app/web/saves.mjs`, `test/saves.test.mjs`, `test/fixtures/save-v060-{greenhouse,won,branch,model}.json`; preserve no real player data in fixtures.

**Interfaces:** Export `SAVE_KEY='one-sentence-world/run/1'`, `BACKUP_KEY='one-sentence-world/backup/0.6'`, `loadSavedRun(storage,{freshRun,greenhouse})->{run,originalRaw,needsBackup,warning}`, `persistSavedRun(storage,run,{originalRaw,needsBackup})->{saved,backedUp,warning}`. New runs carry `formatVersion:2`. Functions accept a Storage-compatible object and never access DOM globals.

- [ ] **Step 1 — Write red tests.** Build fixtures from the version-0.6.0 engine/rooms, not current generated room assumptions. Assert position/fields/turn/won/seed/index/phrases/checkpoint/library/proof survive; load causes zero set/remove calls; only a structurally known original greenhouse receives its flower identity. Test arbitrary saved model room with a bloom field gets no inferred binary fact. Check exact original bytes are backed up before the first v2 write, backup is retained on later writes, and a different pre-existing backup or quota/permission failure prevents either original from being overwritten. Cover corrupted JSON, invalid fact/object bindings, empty storage and unsupported future save versions.
- [ ] **Step 2 — Run red.** `node --test test/saves.test.mjs`; expected missing pure save adapter or migration behavior.
- [ ] **Step 3 — Implement the adapters.** Validate complete old data before supplementing in memory. Preserve old-room metadata absence instead of guessing. Use Task 1 readState and fact validation, existing recipe bounds, and checkpoint/reset-record normalization. Before persisting a migration, store the untouched original bytes once; an existing identical backup is sufficient, a different backup blocks overwrite with an actionable warning. If the main write fails after backup, retain both original and backup. Loading malformed data starts an in-memory fresh session with a warning and no destructive storage operation. Later explicit new-game/save actions use the same preservation rules.
- [ ] **Step 4 — Run green.** `node --test test/saves.test.mjs test/presentation.test.mjs`; verify all fixtures are synthetic project data, contain no personal paths, keys or actual user history.
- [ ] **Step 5 — Commit.** Commit `feat: preserve legacy saves during fact schema migration`.

### Task 5: Native pen.dev designs for the new fact loop

**Files:** Modify only `design/one-sentence-world.pen` and, if useful, a short design-notes section in the approved spec. Native .pen files must never be Read/Grepped or edited outside MCP.

**Interfaces:** Reuse the current greenhouse, preview, inheritance and trace flows. Produce named bilingual desktop/mobile frames and stable UI labels; do not introduce an agent-workbench screen.

- [ ] **Step 1 — Confirm the core gate.** `npm.cmd run demo` must have the two-hop bloom -> next binary fact evidence from Tasks 1–3 before frontend design begins.
- [ ] **Step 2 — Read current pen.dev skill/docs and inspect the exact game URI.** Copy/hash for isolated review is allowed; do not use the active editor implicitly because another project may be open.
- [ ] **Step 3 — Design the actual states.** Add three-choice greenhouse exit, one-fact preview identifying the carried object, a generic room with the same visible object, optional spoiler-marked impact explanation, and save-migration/generation failure feedback. Cover Chinese/English desktop and 390/320px constraints; keep tutorial before victory at two choices. Use existing own vector/shape vocabulary with no external asset imports.
- [ ] **Step 4 — Verify and save.** Use MCP structural checks and meaningful TakeScreenshot views, inspect actual Chinese/English labels and mobile legibility, then save the native file. Exports go only into ignored work/outputs; do not treat screenshots as runtime verification.
- [ ] **Step 5 — Commit.** Stage the native design and any concise notes; commit `design: add device-fact choices and inheritance screens`.

### Task 6: Connect candidate selection, object rendering, persistence and bilingual feedback

**Files:** Create `app/web/progression.mjs`, `test/progression.test.mjs`, `scripts/verify-browser.mjs`, `test/visual-binding.test.mjs`; modify `app/web/ui.mjs`, `app/web/presentation.mjs`, `app/web/visuals.mjs`, `app/game/i18n.mjs`, `index.html`, `style.css`; extend `test/presentation.test.mjs`, `test/i18n.test.mjs`.

**Interfaces:** Replace the fixed [data-fact] NodeList with a dynamically rendered list keyed by definition.id; expose `previewFactChange(room,state,fact)->{before,after,kept,restored}` in presentation.mjs and use existing restoreFact for the result. `advanceRun(run,request,{generateRemote,generateOffline,onProgress})->Promise<{nextRun,level}>` in progression.mjs consumes Task 3 results, applies generationPlan plus independent checkDraft/replay, then returns a new run without mutating the input or writing storage. Dependencies accept `(request,onProgress)` and return a level; remote failure may fall back once to the existing offline generator, and both failures reject. UI calls Task 4 adapters only after this resolves; Task 1 helpers supply canonical text. Existing tutorial controls and prior save/reset behavior remain compatible.

- [ ] **Step 1 — Write red behavior tests.** Assert greenhouse has two candidates before victory and three at victory; a canonical English flower sentence maps to the same fact as Chinese; unrelated same-kind devices render independent states; and custom carried appearance is unchanged across rooms. Test generic true/false reset previews, actual FactProof explanation text in both languages and no automatic full-solution display. Inject failing remote and offline generators into advanceRun and assert unchanged original index/fact/checkpoint; inject a valid offline recovery and assert one transition with source offline. The headless browser scenario checks preview cancellation and that persistence occurs only after a complete validated transition.
- [ ] **Step 2 — Run red.** `node --test test/presentation.test.mjs test/i18n.test.mjs test/visual-binding.test.mjs test/progression.test.mjs`; run the isolated browser scenario and confirm it cannot find the new third choice/flow yet. Use an owned headless browser/profile only, no user browser automation or computer use.
- [ ] **Step 3 — Implement according to the native design.** Bind builtin and custom visuals to each object's explicit stateField; use defaults for old objects. Show source object, canonical sentence and actual reset changes; label carried objects and keep proof collapsed with a spoiler warning. Parse/capture only declared facts; confirm before reset/generation. Apply v2 results to the run only after local verification succeeds; keep the checkpoint on errors. UI displays model vs offline, provenance and carried art truthfully. Wire safe saves and clear temporary-play warnings; language toggles change text only. Render all model/user text as textContent.
- [ ] **Step 4 — Run green and actual UI flow.** Run the red unit tests and `npm.cmd run verify`. In an isolated origin and profile, play all three choices, next binary carry, cancel, connection failure/retry, refresh, same greenhouse return and language toggles at 1440/390/320px. Confirm no horizontal overflow/runtime errors. Do not claim physical Mac/iOS/Android verification from headless Windows tests.
- [ ] **Step 5 — Commit.** Commit `feat: make device facts playable across rooms`.

### Task 7: Real-model evidence, documentation and full-branch review

**Files:** Modify `scripts/verify-model.mjs`, `README.md`, `README.zh-CN.md`, `docs/DESIGN.md`, `NOTICE.md` only as needed for new provenance, `package.json`, `package-lock.json`; add a concise release note after actual acceptance. Keep local reports, env and browser profiles ignored.

**Interfaces:** Model smoke supports exactly seeds `[781045,24681357]` x water/power/flower at protocol 2, no more than 2 concurrent calls, at most 6 calls per diagnostic round. Export `summarizeModelChecks(results)->{passed,missingTypes}`; each check records factType, source and independently computed replay/counterfactual/English/identity/next/newArt checks. A resource first-room result uses its applicable resource/legacy proof checks; flower additionally requires next and newArt. It outputs model id, source, attempts, duration and witness checks; never API key, authorization headers or full player inputs. Existing default start command behavior remains documented accurately.

- [ ] **Step 1 — Pin evidence behavior with fake responses.** Extend test/fact-generation.test.mjs to reject result objects whose source/proof labels look successful but whose independent replays or identity checks fail. Verify summarizeModelChecks requires at least one fully checked model success per fact type, with flower new drawing plus outbound fact. Test a complete 6-result fixture with a missing model flower success fails even when every offline replay wins. This checks evidence consistency inside the owned local test service, not cryptographic origin authentication against a malicious server.
- [ ] **Step 2 — Run red, then implement summary/reporting.** `node --test test/fact-generation.test.mjs`; expected unsupported summary checks, then green after the script exposes its pure summary helper. Read live credentials only inside the process from the existing project .env or explicitly supplied path; do not copy it into a checkout or print its values.
- [ ] **Step 3 — Run bounded real-model smoke.** Execute the 6-call round against an ephemeral local server using the configured model. Every success is independently replayed with and without its fact, checked for English coverage, carried identity and required outgoing state/art. If a class is missing, report the exact failed acceptance item; investigate before any new round, and do not repeat unchanged runs to fish for success.
- [ ] **Step 4 — Update public documentation and version only from evidence.** Explain supported facts and limits, all three choices, one-fact replacement, save backups and recovery, model/offline differences, reproduction commands and source-available terms in both READMEs. Keep promises bounded by the actual accepted behavior; no “arbitrary sentences”, global asset growth, statistical success-rate or zero-IP-risk claims. Bump to 0.7.0 only when required acceptance has passed.
- [ ] **Step 5 — Verify whole branch and obtain independent code review.** Run `npm.cmd run verify`, `npm.cmd run demo`, owned-browser verification, `git diff --check`; inspect all changed/tracked paths for private files and required notices. Use requesting-code-review with the approved spec/plan and the complete branch diff; address substantive findings and rerun affected checks. Use verification-before-completion and finishing-a-development-branch to finish with concrete evidence and the selected integration path. Never force-push or include unrelated project work.
- [ ] **Step 6 — Commit final accepted docs and evidence tooling.** Commit `release: document and verify fact-driven gameplay v0.7.0`; keep report artifacts outside the tracked public tree unless they contain only deliberately curated public evidence.

## Self-review against the approved design

- §1–4 intent/loop/scope -> Tasks 1,2,3,6; no free-form code execution or new runtime framework.
- §5 data/truth/input -> Tasks 1,3; both binary values and canonical/ambiguous bilingual input explicitly covered.
- §6 identity/display/one fact -> Tasks 1,2,3,6; carried read-only art separated from active new art.
- §7 versioning/budgets/proof -> Tasks 2,3,7; new outbound fact mandatory on every generic room, not just a demo.
- §8 UI/language -> Tasks 5,6; pen.dev follows the proven core, no computer use.
- §9 saves/API -> Tasks 3,4,6; original bytes and checkpoints retained, version-1 routing tested.
- §10 rights/provenance -> Tasks 3,5,7; original content policy and existing license notices remain.
- §11 evidence -> red/green checks in owning tasks, actual isolated browser flow in Task 6, bounded live smoke in Task 7.
- Review Focus items all have explicit tests in the owning tasks. Public function/type names above are used consistently. Large fixture bodies and implementation bodies are intentionally left out of the plan.

## Execution handoff

Recommended execution method: **Native** — the same implementer carries the tightly coupled facts/engine/proof/API/UI interfaces, followed by one fresh whole-branch reviewer. The subagent-driven alternative uses a fresh implementer and reviewer per task and costs additional handoffs.

Current repo is an ordinary main checkout, with no linked worktree. Ask for worktree consent alongside plan/method confirmation. If consented, prefer Codex's native create_worktree with sourceRoot equal to the game repo and the locally committed approved spec/plan as ref; use the returned workspace explicitly. Otherwise use a dedicated feature branch in the requested project directory. Do not create or move a user-owned chat. Baseline verification is npm.cmd run verify; this project has no dependencies to install.

Status: self-reviewed plan, awaiting user plan review and execution/isolation choice. No implementation changes have been made.
