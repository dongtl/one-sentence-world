# Swarm rebuilding core / 蜂群重建内核

2026-12-03 · Copyright (c) 2026 Dong · PolyForm Noncommercial 1.0.0

This preview implements the approved player-directed rebuilding design. A game-scoped collaboration runtime references HiveScope's concepts—independent members, private conversations, explicit versioned material sharing and stale-output rejection—without importing, executing or modifying that separate developing project. It is not a reskin of a fixed designer/drawing pipeline.

本次将玩法改为“玩家给目标，蜂群改造当前世界”。首个温室用有限材料、施工回合与一句真实事实重置构成闭环。成员分工由模型通过工具决定，Agent 的方案、独立试运行、同伴审查和玩家批准分开记录。没有启动、修改或依赖 HiveScope 的运行环境。

## What runs / 实现范围

| Boundary / 边界 | Implementation / 实现 |
| --- | --- |
| World truth / 世界真值 | `app/swarm/world.mjs`: registered costs/prerequisites, atomic shared-start rounds, max 8 rounds per cycle, victory before final-round failure |
| One fact / 唯一事实 | Current world ID + revision + one atomic field/value; material and combined facts rejected; fresh baseline except that value |
| Proposal / 方案 | `app/swarm/plans.mjs`: real clone simulation across a human reset boundary, costs, blockers, optional objectives and read dependencies |
| Player authority / 玩家权限 | `app/swarm/controller.mjs`: propose → peer reviewed → player approved → committed rounds; human-only reset; idempotent commands; snapshot/restore |
| Collaboration / 协作 | `app/swarm/runtime.mjs`: independent multi-turn sessions, model-directed delegation/help, explicit version sharing, scoped tools, input versions, cancellation and hard budgets |
| Provider / 模型 | Existing game config through `app/server/provider.mjs`; JSON action envelopes, real per-member role histories; no private reasoning export |
| Demo / 复现 | `scripts/swarm-core-demo.mjs`: explicitly scripted offline fixture or opt-in configured model; `demo-player` alone executes real actions; independent evidence replay |

模型等待、观察、讨论、模拟都不花游戏回合。两条操作在同一回合开始状态上校验，不能花两次同一份材料，也不能使用另一条操作刚生成的状态来满足前置条件。成功后任务锁定，可完整查看、保存，从原始起点再挑战；没有尚未实现的“下一任务”。

Two real alternatives are executable: keep full water, then repair the lamp and grow with 1 power left; or keep a repaired facility, then finish with the pump repaired and 0 power. Both optional bonuses cannot be satisfied together in this mission. The exhaustive no-reset search visits 43 distinct states and proves failure; bounded reset search returns a genuine winning path. A capped search reports budget exhaustion, not impossibility.

## Reproduce / 使用

~~~sh
node --test
node scripts/swarm-core-demo.mjs --lang en
node scripts/swarm-core-demo.mjs --priority preserve-pump

# Real configured model; sends up to two bounded directives, no fallback
node scripts/verify-swarm-model.mjs
~~~

Windows PowerShell 的 npm 入口使用 `npm.cmd run demo:swarm` / `npm.cmd run verify:swarm:model`。配置沿用项目 `.env` 中的 `OSW_MODEL_URL`、`OSW_MODEL_NAME`、`OSW_MODEL_API_KEY`；`OSW_MODEL_ENV_FILE` 可以指向本项目的另一个本地配置位置，文件不会复制进报告。不加 `--model` 的离线样例不加载配置。每次运行保留独立的 ignored `work/swarm-core-*` 目录，不覆盖此前失败。

Official DeepSeek Flash's swarm turns use `thinking:enabled`, low effort and an 8192-token combined ceiling; `OSW_SWARM_THINKING=disabled` uses 2048 tokens. Existing classic generator requests keep their settings. The adapter uses JSON envelopes without a native `tools` parameter and discards `reasoning_content`; see [DeepSeek JSON output](https://api-docs.deepseek.com/guides/json_mode/) and [thinking mode](https://api-docs.deepseek.com/guides/thinking_mode/). Generic compatible providers receive the envelope protocol with their default reasoning behavior; not every provider has been tested.

每条指令最多 12 次模型调用、2 并发、5 成员、90 秒。取消立即停止工具接受，但底层服务未确认停止的请求仍占并发槽，防止新请求叠加突破上限。优先级改变、输入版本更新或世界重置会拦截旧结果。改稿只使依赖旧版本的产物失效，无关材料继续保留。首任务物理规则固定；没有任意编辑物理规则的工具。

## Evidence and limits / 实测与限制

The first two bounded live pairs are retained as failures: fast mode did not complete both priorities. The first pair also exposed a real runtime bug: discarded/failed responses left unmatched user messages, poisoning subsequent role-delimited calls. RED→GREEN tests now preserve prior complete pairs without fabricating assistant responses. Safe domain experiment reports were added to distinguish a wrong plan from a broken model connection. A subsequent pair found actual planning failures, a valid plan for a different objective, and missing peer-review completion. Engine rejection was preserved throughout.

前两组真实请求的失败没有替换成内置成功：既有跨轮规划错误，也有我们接入会话、审查反馈方面的问题。后续修正采用真实工具证据和定向回归，未降低事实、资源或独立审查门槛。

The third bounded pair, using the configured `deepseek-flash` with low-effort thinking and the repaired protocol, completed both cases through real coordinator/reviewer conversations and actual engine execution:

| Priority / 优先级 | Real model turns / 真实模型回合 | Elapsed / 耗时 | Retained fact / 记忆 | Verified outcome / 验证结果 |
| --- | --- | --- | --- | --- |
| Backup power / 备用电力 | 9 | 32.341 s | water = 3 | Won; power 1; pump unrepaired |
| Preserve repair / 保住修复成果 | 6 | 10.455 s | pump = 1 | Won; power 0; pump repaired |

Both cases include explicit versioned handoff, a different member's fresh simulation/review, demo-player approval/reset, a save/load at the reset boundary, and independent replay of all submitted construction operations. The successful pair and all four earlier failed directives remain in ignored private evidence. These were three development revisions, with both protocol and model settings changed: **not a controlled thinking benchmark, not a stable 2/2 success rate**. The model chose two members rather than a forced five-member display.

经典模式的隔离浏览器回归和声音回归通过：教程、三种事实选择、断网恢复、刷新续玩、取消、中文/英文与 1440/390/320 布局、声音独立开关/音量/静音/本机配音均按原流程检查。没有操控用户的浏览器会话。

## Independent review / 独立审查

One fresh read-only whole-branch review identified nine Important issues. A classic-provider configuration issue was also graded Important because an irrelevant swarm option could prevent the existing game from starting. All ten received offline failing reproductions: **16 RED→GREEN regression tests**, followed by **210 passing full-suite tests**. No second review or extra live calls were substituted for tests.

修复覆盖：施工/重置返回值与内部状态隔离；玩家批准绑定预览的方案版本与幂等收据；胜利世界停止新提案与模型调用；求助消息只在回答被接受后确认消费；方案改稿区分历史来源与仍需当前有效的依赖；验证器强制版本化批准并核对模型/样例来源；加载存档时拒绝可检测的不可能世界与缺少真实审查身份的状态；已取消或无效的新指令不撤销原有工作；全局事件序号与工具收据序号分开；新模式的配置只在需要该模式时校验。

The two unchanged accepted model plans were then executed again through the corrected controller: version-bound demo-player approval, real construction, one truthful reset and snapshot restoration all passed the stricter eleven checks. This is explicitly recorded as **recorded-model-plan-replay, zero fresh model turns**, with SHA-256 links to the untouched original live reports. The original 32.341/10.455-second measurements remain historical model-run times; replay is not a new model success-rate sample. Legacy schema-1 reports retain their original unversioned approval format; new demo reports use schema 2. Local invariant checks are not cryptographic authenticity for edited save files.

The offline fixture proves protocol and engine execution, not model intelligence. Controller snapshots restore committed work/remaining approvals, not unfinished model conversations. Raw directives/private histories are absent from diagnostic fields; model-derived plan titles or game text may reuse user words. New browser saves and all new pen.dev screens remain the next integration phase; the v0.9 classic UI, saves, language switching and audio are preserved. No new third-party assets, audio, dependencies or license changes are introduced.

当前只是一个温室任务的命令行内核。尚未验证真实玩家的趣味、长期多任务内容、任意规则改造、自动素材建造 UI、模型稳定成功率或商业成品标准；也没有以相同预算证明蜂群优于单次整包规划。设计与实现顺序见 [批准的完整方案](../superpowers/specs/2026-12-03-swarm-rebuild-design.md)。
