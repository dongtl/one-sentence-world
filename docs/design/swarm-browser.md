# Swarm rebuilding browser design / 蜂群重建原型

Native source: [swarm-rebuild.pen](../../design/swarm-rebuild.pen), page **蜂群重建 · 0.10**. Edited with pen.dev MCP, preserved as an encrypted native document; do not parse or hand-edit it. The classic native file remains separate. All shown states are design samples derived from the real engine and the retained two-member model run, not a claim of current live activity.

## Screen contract / 画面与操作

| Native frame | Purpose / player action | Data / constraint |
| --- | --- | --- |
| 桌面 · 任务开始 | Understand mission/resources; choose priority and issue a directive | Initial material3/power3/water0,8 rounds; no fake agents |
| 桌面 · 蜂群规划与返工 | See actual members/tool results; cancel | No game clock/resource cost for model waiting; submitted experiments may fail |
| 桌面 · 审查方案 | Inspect phase costs, retained fact and final tradeoff; approve version | Water route: pump+fill, retain water3, lamp+grow; end power1/pump0 |
| 桌面 · 已施工与记忆入口 | See committed facility changes; explicitly open memory preview | After prefix: material1/power2/water3/pump1,turn2 |
| 桌面 · 比较记忆与确认重置 | Choose exactly one true atom; compare before/after; confirm or return | Only chosen value survives. Choosing a fact different from approved route clears that continuation |
| 桌面 · 本轮失败与保留成果 | Stop construction; keep a true fact or rechallenge | Failure at turn8; no permanent task deletion; observations remain |
| 桌面 · 胜利与重新挑战 | Explain goal/bonus outcome; view records or start original mission | No paid planning/reset on won world and no nonexistent next mission |
| 桌面 · 未配置模型与手动练习 | Explain no model; explicitly use registered manual actions | Manual source, real costs/preconditions, no simulated swarm claimed |
| 桌面 · 协作与施工回放 | Inspect public task/tool/plan/player receipts and export | No private conversation/reasoning/raw-directive field |
| 手机 · 温室与指挥 | Keep task/resources, readable facility list and primary action reachable | 390px, command editor collapses; no tiny unlabeled icon guessing |
| 手机 · 真实记忆确认 | Stack fact choices and compact before/after table | Independent confirm, return changes nothing |
| 手机 · 320 窄屏 | Same hierarchy at 320px | Reflow controls, never scale the entire desktop UI down |
| English · Greenhouse command | English main layout | Meaningful labels, real state, independently wrapping text |
| English · One true fact reset | English confirmation | Same truth, costs and human authority as Chinese |

## Layout and visual assets / 布局和素材

Desktop: one dominant greenhouse stage, a 392px action/plan column, top resource/round strip and restrained navigation. Mobile: single column, compact state list, collapsible directive editor and persistent primary operation. Secondary rules, logs and audio settings expand on demand. Use system fonts in the actual game; native Inter/Noto Sans references are design-only.

Dark forest ground, readable light text, mint action/selection, amber unmet requirements, and a restrained water state cue. Avoid a grid of generic cards. Every facility has name, current state and actual preconditions. Original greenhouse environment was generated once as editable SVG in pen.dev, then background/stray generated annotation paths were corrected there. It is reused across screens. `app/web/swarm-art/greenhouse.svg` is an inert decorative environment; real water/lamp/plant/activity overlays are derived from world truth. No stock art, recorded music or bundled voice model.

Native Get visitors were run for each completed section alongside native screenshots. The connector's bounds visitor reports a repeated +50px text offset and ignored flex x/y warnings that disagree with its actual native rendering; adding x/y does not correct it and was not used to fake a clean count. Exported 1x PNGs were visually inspected at real dimensions. The implemented browser must pass actual DOM bounding/viewport checks rather than inheriting those reported offsets.

## Runtime contract / 接入约束

- `#swarm-world`: original scene, facility labels and current true state. Map decoration never changes the rules.
- `#swarm-directive`, `#priority`: transient input; language switching does not change world or persist a private command.
- `#primary-action`: one current action—plan, review/approve, execute next round, choose memory, or rechallenge. Approval binds the displayed plan id/version. Without a model, its initial action opens manual practice. On phones it stays fixed at the bottom of the viewport.
- `#swarm-progress` / `#cancel-plan`: real model events/elapsed budget and cancellation; keep committed state on stop/error.
- `#memory-dialog`: engine-derived atomic candidates, exact reset preview and explicit confirmation. Zero/negative facts may be true; a changed value is not automatically a benefit.
- `#log-dialog`: public model and player events, clearly distinguished from the main game. Sample/fixture sources must remain labeled.
- `#save-warning`: storage corruption/quota/unavailable status; preserve original bytes and offer local export/recovery. New mode uses its own key.
- Existing independent music/effects/voice/mute controls and local narration are reused; the page starts silent until enabled.

The first task remains one greenhouse; multi-mission worlds, arbitrary physics editing and expanding the asset library are later work. Prototype completion does not establish commercial readiness, subjective enjoyment or long-run model success.

Runtime previews GEecl (desktop1440×1000) and KI61K (phone390×1100) are adjacent to the designs. Both loaded the actual local `/swarm`; the phone DOM confirmed no horizontal overflow. A later native screenshot request timed out and the connector reported capture busy. The shipped game was instead verified through owned headless browser screenshots/DOM, including both locales, dialogs and 1440/390/320px. This does not imply a successful native screenshot check.
