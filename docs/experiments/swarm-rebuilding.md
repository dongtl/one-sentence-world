# Developer experiment: swarm rebuilding / 开发实验：蜂群建造

This is retained development reference, separate from the original player experience. It is not the normal game entry.

此处保留已实现的独立建造实验，作为 Agent 协作参考，不属于原游戏的正常玩法入口。以下为0.10实验的历史使用与验证说明。

## Swarm rebuilding: play in the browser (v0.10)

The next mode lets you **command agents to rebuild the current world**. The first mission is a greenhouse with 3 material and 3 power. Repairing both necessary facilities costs 4 material: a truthful one-fact reset is essential. Saving water can preserve backup power; saving a repaired facility can preserve the pump at victory. These are different resource strategies.

Start with `npm start` (Windows PowerShell: `npm.cmd start`) and open **[Swarm rebuilding](http://127.0.0.1:4173/swarm)**. The header links both ways between it and classic exploration at `/`. They use separate saves. No frontend build or dependencies to install. Chinese/English and independent music/effects/local narration/mute work in both modes.

![Swarm rebuilding: a real model proposal in the playable greenhouse](../images/swarm-v010-en.png)

*Actual browser UI replaying the retained, independently reviewed model run. This screenshot makes no new model calls. The greenhouse is one bounded mission; it is not yet an endless construction game.*

1. Choose **Make it bloom**, **Bloom with backup power**, or **Bloom with the pump intact**. Optionally add a directive. Changing the dropdown alone does not change an existing proposal: ask the swarm to plan again to submit the new preference.
2. Press **Ask the swarm to plan**. Members delegate, share versioned artifacts, simulate and review. The page shows actual events, calls and elapsed time. Waiting spends no game rounds. A cancelled or failed job leaves committed construction intact; there is no scripted model-success fallback.
3. **Review proposal** shows actual engine-simulated rounds, costs, the future retained fact and final tradeoff. **Approve this version**, then **Build the next round**. Approval never executes all rounds automatically.
4. At the reset boundary, choose a fact **already true now**. Compare all values before/after, then confirm. Only that atom survives; other resources/facilities return to baseline and the round counter returns to zero. A different fact clears the approved remaining route.
5. Continue the approved rounds to a real bloom. The result checks your selected preference. After eight unsuccessful construction rounds, preserve a fact and retry or rechallenge the baseline. A won mission offers rechallenge, with no automatic next mission or paid request.

Click a labeled facility to see its exact rules. **Build manually** uses the same real costs and preconditions, accepts up to two compatible operations with costs totaled, and cancels an unexecuted proposal when construction succeeds. Without a configured model, the primary button offers manual practice and the source is explicitly labeled. Text cannot invent resources or arbitrary new physics. On phones the scene becomes a readable facility list and the primary action remains at the bottom.

![Exactly one current fact survives: full before-and-after preview](../images/swarm-memory-v010-en.png)

*Same retained real-model run, replayed in the shipped UI. The preview is not a world mutation.*

~~~sh
# Offline, explicitly SCRIPTED protocol fixture; no API calls or keys
npm run demo:swarm -- --lang en

# Real agents: configure the game's .env as described below, then opt in
npm run verify:swarm:model -- --en
~~~

In Windows PowerShell, use `npm.cmd` in place of `npm`. The real check sends two directives to your configured model: prioritize backup power, then preserve the repaired pump. Each directive allows at most **5 members, 2 concurrent requests, 12 model turns and 90 seconds**. API usage is billed by your provider. `demo:swarm -- --model --priority backup-power --lang en` runs only one live case. Without `--model`, the demo never loads model credentials.

Members have separate conversations, dynamically delegate work, explicitly share artifact versions, simulate proposals, and obtain another member's independent review. There is no agent shell, arbitrary file access or generated-code execution. JSON action envelopes are executed by the harness; this adapter does not claim native function calling. Official DeepSeek Flash uses low-effort thinking for this new core; `OSW_SWARM_THINKING=disabled` opts into the measured fast mode. Classic model settings are unchanged. Private reasoning is discarded, not displayed or exported.

The CLI's clearly named **demo-player** automates human approval/construction/reset only for its demonstration. In the browser **you** perform them. Agents only propose and simulate. **Collaboration & construction** opens public tool events and player commits; export contains the mode's checkpoint and public records, not private conversations or a raw-directive field. Typed directives are transient. Tool failures and rejected experiments remain visible. Private runs, profiles and logs under `work/` are ignored from Git.

**Autosave:** every committed command and public planning update saves to `one-sentence-world/swarm/1`; one previous valid checkpoint is retained. Reload/restart using the **same browser and address/port** resumes the world and approved remaining rounds, including a pending reset. Unfinished model calls are marked interrupted and must be started again. Damaged bytes are preserved until explicit backup recovery or a new game; export the raw damaged save first if needed. Full/blocked storage warns and continues in memory. Clearing browser data, changing origin/device or private browsing may lose the local save. Export is currently for backup/diagnostics, with no in-game import UI. Classic progress uses another key.

Continue the same save in one tab. If another page changes it, this page stops writing and offers separate local/shared exports before reloading the latest checkpoint. Full in-memory records remain downloadable even beyond the autosave size cap; the log shows the latest 256 entries. Manual preferences save and determine the result; editing a pending proposal's preference is a draft until replanning or manual construction. A temporary service connection failure offers **Retry connection**, separate from “no model configured” and from the last run's recorded source.

Use the computer instructions below on Windows or macOS. For same-Wi-Fi phones, use the computer's LAN address and append `/swarm`, e.g. `http://192.168.1.20:4173/swarm`; `127.0.0.1` on a phone means the phone itself. No desktop/mobile app is required. Model configuration stays in the **server's** `.env`, never in phone settings or frontend JavaScript. Restart the service after configuring it. For hosting, the same Node service serves the page and `/api/swarm`; this mode is not a static-only deployment. The bounded shared job gate is not user authentication or per-user billing isolation.

`npm run verify:swarm:browser` runs isolated offline fixture/manual UI checks with no model usage. `npm run verify:swarm:browser -- --model` opts into **exactly two** bounded live page/HTTP playthroughs. It reads the game's `.env` or `OSW_MODEL_ENV_FILE`; never put API keys on the command line. See [v0.10 browser design and evidence](../releases/0.10.0.md), [native pen.dev source](../../design/swarm-rebuild.pen), and [core design](../releases/swarm-core.md). Two observed successful runs do not establish reliability, subjective fun or commercial readiness.



## 蜂群重建：浏览器可玩版（v0.10）

下一种玩法是 **指挥 Agent 改造当前世界**。首个温室任务只有 3 份材料、3 格电，两台必要设施的维修合计需要 4 份材料，必须利用真实事实跨轮重置。保留水量可以省下备用电力，保留修复状态可以让通关后的水泵仍然修好，形成不同的资源取舍。

执行 `npm.cmd start`（macOS 使用 `npm start`），打开 **[蜂群重建](http://127.0.0.1:4173/swarm)**。页头可以切换 `/` 的经典探索模式，两种模式独立存档。无需前端构建或安装依赖；两种模式都支持中英文切换和独立的音乐、音效、本地旁白与静音。

![蜂群重建：可玩的温室与真实模型审核方案](../images/swarm-v010-zh-CN.png)

*实际浏览器界面，回放已保留、已独立审核的真实模型记录；截图不产生新模型调用。当前是一个有限温室任务，还不是无限建造游戏。*

1. 选择「先让花开」「开花后留备用电」或「开花后保住水泵」，也可以补充指令。仅修改下拉框不会改写已生成方案；点击重新规划，才会提交新偏好。
2. 点击「交给蜂群规划」。成员真实派工、共享版本化成果、试运行并互审；页面显示实际成员、调用、事件和用时。等待不消耗游戏回合；取消或规划失败不改写已施工世界，也不会用脚本假冒模型成功。
3. 「审查方案」会展示内核预演的每回合操作、代价、将来能保留的事实与最终取舍。「批准这个版本」后，再逐次点击「施工下一回合」，不会一次自动完成整条路线。
4. 到重置边界，选择一句 **此刻已经成立** 的事实，逐项比较重置前后，再确认。只有这一项保留，其余资源和设施回到起点，回合归零；选择与方案不同的事实会清除后续路线。
5. 继续施工直到真的开花，结算会核对所选偏好。八回合未完成时，可保留成果再来一轮，或重新挑战原始温室。胜利后只有明确的重新挑战，不自动生成不存在的下个任务，也不自动调用付费模型。

点击有名称的设施查看真实规则。「手动施工」同样核对前置条件与合计消耗，一回合最多两个兼容操作；施工成功后取消尚未执行的方案。未配置模型时，主按钮直接进入明确标记的手动练习。自然语言不能凭空增加资源或创造任意物理规则。手机使用设施列表，主操作固定在底部。

![只留下此刻的一句事实，逐项查看重置前后](../images/swarm-memory-v010-zh-CN.png)

*同一份真实模型记录在正式页面中的回放；预览尚未改变世界。*

~~~powershell
# 离线脚本样例，明确标记 fixture；不调用模型、不读取密钥
npm.cmd run demo:swarm

# 真实蜂群：按下方说明配置本游戏 .env 后，主动运行
npm.cmd run verify:swarm:model
~~~

macOS/Linux 终端将 `npm.cmd` 换成 `npm`。真实检查会分别发送“保留备用电力”和“保住修复成果”两条指令，每条最多 **5 位成员、2 个并发请求、12 次模型回合、90 秒**，模型服务按你的账号计费。仅测一条可运行 `npm.cmd run demo:swarm -- --model --priority backup-power`。不加 `--model` 的样例不会加载模型凭据。

成员有独立对话，按需派工、明确共享版本化产物、试运行方案，并由另一位成员独立审查。没有模型 shell、任意文件访问或生成代码执行工具。Harness 执行严格 JSON 动作信封，这个适配器不冒称原生函数调用。新内核对官方 DeepSeek Flash 使用低强度推理，设置 `OSW_SWARM_THINKING=disabled` 可以测量关闭推理的模式；经典出题参数不变。私有思考不展示、不导出。

命令行里的 **demo-player** 只为演示代替玩家操作；浏览器里，批准、施工、留一句与重置都由 **你** 完成。Agent 只能提案与模拟。「协作与施工记录」展示公开工具事件和玩家提交；导出内容是本模式存档与公开记录，不包含私密对话或独立的指令原文字段。输入指令只在当次页面使用。失败实验和规则拦截仍保留。`work/` 下的原始运行、浏览器配置和日志均忽略发布。

**自动存档：** 每次已提交操作和公开规划进度写入 `one-sentence-world/swarm/1`，保留上一份有效检查点。电脑或页面重启后，用 **同一浏览器和原网址、端口** 访问即可继续，包括等待重置和已批准的余下步骤。未完成的模型请求会标记中断，需要重新发起。损坏存档保留原始内容，必须明确恢复备份或新开一局；可以先导出损坏原文。存储已满或禁用时提示无法保存，并在内存中继续。清理浏览器数据、切换设备或地址、无痕模式都可能丢失本地进度。导出当前用于备份与诊断，尚无游戏内导入入口；经典模式使用另一个存档键。

请在一个标签页继续同一存档。检测到别页改动时，本页停止写入，并可分别导出本页与共享进度，再载入最新检查点。超过自动存档大小上限时，内存中的完整记录仍可下载；页面展示最近 256 条。手动偏好会保存并参与结算；待审或已批准方案上的偏好修改，在重新规划或手动施工前属于草稿。临时服务断线可「重试连接」，与「未配置模型」及历史运行来源分别显示。

Windows/macOS 按下方电脑教程启动；同一 Wi-Fi 下的手机使用电脑局域网地址并添加 `/swarm`，例如 `http://192.168.1.20:4173/swarm`。手机上的 `127.0.0.1` 指手机本身。无需安装客户端。模型只配置在 **运行服务的电脑或服务器** `.env` 中，修改后重启服务；密钥不进入手机设置或前端脚本。上线时由同一个 Node 服务提供页面及 `/api/swarm`，不能仅发布静态文件。共享任务限额不等于用户登录或逐用户费用隔离。

`npm.cmd run verify:swarm:browser` 用隔离浏览器检查手动和 fixture 页面，不产生模型费用；加 `-- --model` 会主动执行 **两次** 有预算上限的真实页面/HTTP 试玩，读取游戏 `.env` 或 `OSW_MODEL_ENV_FILE`，不要在命令行填写密钥。参见 [v0.10 设计与实测](../releases/0.10.0.md)、[原生 pen.dev 稿](../../design/swarm-rebuild.pen)、[核心设计](../releases/swarm-core.md)。两次成功样本不证明稳定成功率、主观趣味或商用品质。
