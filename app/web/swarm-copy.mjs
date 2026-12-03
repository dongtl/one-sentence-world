// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
const words = {
  brand: ['世界只存一句话', 'One Sentence World'], mode: ['蜂群重建', 'Swarm rebuilding'], classic: ['经典探索', 'Classic exploration'],
  missionTag: ['任务 01 · 温室重启', 'MISSION 01 · GREENHOUSE'], mission: ['让这株幼苗，重新开花。', 'Give this seedling a second chance.'],
  missionBody: ['材料只够修好一台设备。指挥 AI 蜂群寻找跨轮方案，再亲手决定：哪一条事实值得留下？', 'There is material for just one repair. Ask the AI swarm for a route across resets. You decide which true fact survives.'],
  material: ['材料', 'Material'], power: ['电量', 'Power'], water: ['水量', 'Water'], pump: ['水泵', 'Pump'], lamp: ['育苗灯', 'Grow lamp'], bloom: ['幼苗', 'Seedling'],
  cycle: ['轮次', 'Cycle'], rounds: ['回合', 'Round'], working: ['已修复', 'Repaired'], broken: ['待修复', 'Broken'], flower: ['已开花', 'Blooming'], seedling: ['未开花', 'Not blooming'],
  full: ['已灌满', 'Full'], empty: ['空水箱', 'Empty'], state: ['当前状态', 'Current state'], scene: ['温室现场', 'The greenhouse'], inspect: ['点击设施查看条件与操作', 'Select a facility to inspect its rules'],
  guide: ['怎么开始', 'How to play'], step1: ['定目标', 'Set a goal'], step2: ['审查并施工', 'Review & build'], step3: ['留一句，再重来', 'Keep one fact & reset'],
  stepBody: ['规划不消耗回合。施工由你批准；重置前，只能选择此刻已经成立的一条事实。', 'Planning uses no rounds. You approve construction; a reset keeps exactly one fact that is already true.'],
  commandTitle: ['你来决定方向', 'You set the direction'], directiveLabel: ['给蜂群的指令（选填）', 'Directive to the swarm (optional)'],
  placeholder: ['例如：试试保留修好的水泵，比较两条路线。', 'Try keeping the repaired pump. Compare the two routes.'],
  commandHelp: ['蜂群可分工、试运行和互审。操作仍遵守下方温室规则；文字不能凭空增加资源。', 'Members can delegate, simulate and review. The greenhouse rules still apply; text cannot create free resources.'],
  priority: ['这次更在意什么？', 'What matters this time?'], priorityBloom: ['先让花开', 'Make it bloom'], 'backup-power': ['开花后留备用电', 'Bloom with backup power'], 'preserve-pump': ['开花后保住水泵', 'Bloom with the pump intact'],
  priorityHelp: ['备用电与保住水泵在本任务中不可同时满足。每次选择一个偏好；胜利结果会核对它。', 'Backup power and an intact pump cannot both be achieved here. Choose one preference; the result is checked against it.'],
  draftPriority: ['新偏好尚未提交；当前方案仍按此目标结算：', 'New preference is a draft. The current proposal still uses:'], draftPriorityHelp: ['重新规划，或手动施工成功后，新偏好才会生效。', 'Replan or commit a manual round to apply the new preference.'],
  plan: ['交给蜂群规划', 'Ask the swarm to plan'], review: ['审查方案', 'Review proposal'], execute: ['施工下一回合', 'Build the next round'], resetAction: ['选择一句，再重置', 'Choose a fact & reset'], retry: ['重新挑战温室', 'Rechallenge the greenhouse'],
  planning: ['蜂群正在推演…', 'The swarm is planning…'], planningBody: ['成员与试运行来自实际事件。世界尚未改变；你可以随时取消。', 'Members and simulations below are real events. Your world has not changed; you can cancel.'], cancel: ['取消规划', 'Cancel planning'],
  offline: ['未配置模型 · 手动练习', 'No model · manual practice'], checking: ['正在检查模型连接', 'Checking model connection'], model: ['AI 模型协作', 'AI model collaboration'], fixture: ['测试样例 · 非真实模型', 'Test fixture · not a real model'], custom: ['自定义提供方', 'Custom provider'],
  offlineBody: ['服务端没有可用模型。可以先手动体验相同的施工与记忆规则；配置 .env 后重启服务，才能使用 AI 蜂群。', 'The server has no model. Try the same construction and memory rules manually. Configure the server .env and restart to enable the AI swarm.'],
  unavailable: ['服务暂时无法连接', 'Service temporarily unavailable'], modelRetry: ['重试连接', 'Retry connection'],
  unavailableBody: ['暂时无法确认服务连接，不能据此判断模型未配置。重试连接，或先手动练习；已施工进度保持原样。', 'The service connection could not be checked. This does not mean a model is unconfigured. Retry, or practice manually; committed progress is unchanged.'],
  lastRun: ['上次规划来源', 'Last planning source'], unknownTool: ['未知工具', 'Unknown tool'], eventQueued: ['等待调用配额', 'Waiting for a call slot'],
  handoff: ['交接成果', 'Artifact handoff'], experiments: ['实际规则试运行', 'Actual rule simulations'], need: ['需要', 'Needed'], actual: ['当前可用', 'Available'], logTail: ['页面展示最近 256 条，导出包含完整记录。', 'The page shows the latest 256 entries; export includes the complete records.'],
  saveConflict: ['存档被另一个页面改动，已停止写入，避免覆盖进度。请先导出本页和共享存档，再重新载入最新检查点。', 'Another page changed the save. Writes have stopped to protect both versions. Export this page and the shared save, then reload the latest checkpoint.'],
  sharedExport: ['导出共享存档原文', 'Export shared save bytes'], reloadSave: ['重新载入最新存档', 'Reload latest checkpoint'], SAVE_CONFLICT: ['另一个页面已改动存档；请在存档提示中导出并重新载入。', 'Another page changed the save. Use the save notice to export and reload.'],
  manual: ['手动施工', 'Build manually'], manualTitle: ['自己试一回合', 'Try one construction round'], manualHelp: ['最多选择两个操作。条件按回合开始时核对，消耗合计扣除；等待不能与其他操作同选。', 'Choose up to two operations. Preconditions use the start of the round; costs are totaled. Waiting must be used alone.'],
  manualWarning: ['手动施工成功后，未执行的方案会失效，正在进行的规划会取消。', 'A successful manual round cancels pending planning and the remaining approved proposal.'],
  cost: ['消耗', 'Cost'], noCost: ['不消耗资源', 'No resource cost'], requirements: ['条件', 'Requires'], outcome: ['结果', 'Result'], available: ['现在可执行', 'Available now'], unavailable: ['尚不可执行', 'Unavailable'],
  repair_pump: ['修水泵', 'Repair pump'], repair_lamp: ['修育苗灯', 'Repair grow lamp'], fill: ['灌满水箱', 'Fill tank'], grow: ['点灯育苗', 'Grow flower'], wait: ['等待一回合', 'Wait one round'],
  req_pump0: ['水泵未修复', 'Pump is broken'], req_lamp0: ['育苗灯未修复', 'Grow lamp is broken'], req_pump1: ['水泵已修复', 'Pump is repaired'], req_grow: ['育苗灯已修复，水箱已灌满', 'Lamp repaired and tank full'], req_wait: ['没有前置条件', 'No precondition'],
  result_repair_pump: ['水泵变为已修复', 'Pump becomes repaired'], result_repair_lamp: ['育苗灯变为已修复', 'Lamp becomes repaired'], result_fill: ['水量设为 3（不会叠加）', 'Water becomes 3 (does not stack)'], result_grow: ['幼苗开花，任务胜利', 'The seedling blooms; mission won'], result_wait: ['只推进回合', 'Only advances the round'],
  confirmBuild: ['确认施工一回合', 'Confirm one round'], selectOperations: ['选择操作后查看真实预演。', 'Choose operations for an engine preview.'], previewOnly: ['这只是预演，尚未扣除资源。', 'Preview only. No resources have been spent.'],
  back: ['返回', 'Back'], close: ['关闭', 'Close'], before: ['现在', 'Now'], after: ['重置后', 'After reset'], field: ['项目', 'Field'], kept: ['保留', 'Kept'],
  memoryTitle: ['世界只存这一句', 'The world keeps one sentence'], memoryHelp: ['选择当前世界中一条已经成立的事实。材料、电量、设施和回合等其余状态回到起点；重置会进入下一轮。', 'Choose one fact that is true now. All other values return to the starting baseline, including resources and facilities. The next cycle begins.'],
  memoryDefault: ['选择左侧的一句，查看重置后的完整资源变化。', 'Choose a sentence to preview all changes after reset.'], memoryConfirm: ['只留这一句，确认重置', 'Keep only this fact & reset'],
  noAdvantage: ['这条事实与起点相同，不会增加跨轮优势。', 'This fact equals the baseline and adds no advantage.'], changedFact: ['只有标记「保留」的值跨轮。数值改变不一定对目标有利。', 'Only the value marked “Kept” crosses cycles. A changed value may not help the goal.'],
  sameRoute: ['这与批准的方案一致，重置后可继续余下施工。', 'This matches the approved route. Its remaining rounds can continue after reset.'], differentRoute: ['这与批准方案保留的事实不同。确认后将清除余下方案，需要重新规划或手动施工。', 'This differs from the approved fact. Confirming clears its remaining rounds; replan or build manually.'],
  planTitle: ['先看清楚，再批准', 'Understand it before approval'], planHelp: ['下面是规则内核的试运行，世界尚未改变。批准后仍需逐回合施工；重置永远单独确认。', 'This is an engine simulation. Your world has not changed. Approval still requires round-by-round construction and a separate reset confirmation.'],
  approve: ['批准这个版本', 'Approve this version'], version: ['版本', 'Version'], peer: ['独立成员已复核', 'Independently reviewed'], futureFact: ['完成前段施工后，可保留', 'After these rounds, you can keep'],
  noPlan: ['暂时没有可批准的方案。可以修改偏好再试，或手动体验。', 'No proposal is ready for approval. Try a different preference or build manually.'], planReady: ['方案已通过试运行与独立互审。先检查代价和保留的事实。', 'An engine-tested, independently reviewed proposal is ready. Check its costs and retained fact.'],
  approved: ['方案已批准。每次按钮只提交一个真实回合。', 'Proposal approved. Each press commits one real round.'], awaitingReset: ['前段施工完成。此刻的真实事实，才有资格带入下一轮。', 'The first stage is built. Only a fact true right now can cross into the next cycle.'],
  winTitle: ['温室重新开花了。', 'The greenhouse blooms again.'], winBody: ['你把一次资源不足，变成了两轮之间的接力。', 'You turned a resource shortage into a relay across cycles.'],
  bonusYes: ['偏好目标已达成', 'Preference achieved'], bonusNo: ['主任务已完成，偏好目标未达成', 'Main mission won; preference not achieved'],
  failedTitle: ['本轮回合用尽。成果还能留下。', 'This cycle is out of rounds. Keep what you learned.'], failedBody: ['施工已停止。保留一条真实事实再来一轮，或重新挑战原始温室。', 'Construction has stopped. Keep one true fact for another cycle, or start the original greenhouse again.'],
  rules: ['玩法与规则', 'How to play & rules'], rulesBody: ['每轮最多 8 回合，每回合最多两个操作。起始材料 3，只够支付一次消耗 2 材料的维修；修水泵和修灯都需要材料。只靠一轮无法开花，需要把一项真实成果留到下一轮。重置不消耗施工回合，但其余状态全部恢复起点。', 'Each cycle has up to 8 rounds and each round up to two operations. Starting material is 3, enough for only one repair costing 2. Both pump and lamp need repairs. One cycle cannot produce a bloom: carry a true result into another cycle. Resetting uses no construction round, but every other value returns to baseline.'],
  logs: ['协作与施工记录', 'Collaboration & construction'], logHelp: ['记录真实的公开工具事件、试运行、方案版本和玩家提交。没有模型的私密对话或隐藏思考。', 'Actual public tool events, simulations, proposal versions and player commits. No private conversations or hidden reasoning.'],
  modelEvents: ['模型协作事件', 'Model collaboration events'], playerEvents: ['玩家施工记录', 'Player construction records'], emptyLog: ['尚无记录', 'No records yet'],
  export: ['导出本模式存档与公开记录', 'Export this mode’s save & public records'], exportRaw: ['导出原始损坏存档', 'Export raw damaged save'],
  saveCorrupt: ['此浏览器的蜂群存档损坏，原始内容已保留。恢复备份或明确新开一局后才能继续。', 'This browser’s swarm save is damaged. Original bytes are preserved. Restore a backup or explicitly start a new game to continue.'],
  saveUnsaved: ['无法保存进度：浏览器存储已满或被禁用。当前可在内存中游玩，请先导出存档再关闭页面。', 'Progress cannot be saved: browser storage is full or blocked. You can play in memory. Export before closing the page.'],
  recover: ['恢复上一份有效备份', 'Restore previous valid backup'], discard: ['放弃损坏存档，新开一局', 'Discard damaged save & start again'], recoveryTitle: ['确认存档恢复', 'Confirm save recovery'], recoveryBody: ['这会用上一份有效备份替换损坏存档。建议先导出原始内容；恢复前不会写入替换。', 'This replaces the damaged save with the previous valid backup. Export the original first if needed. Nothing is replaced until confirmation.'],
  discardBody: ['这会用全新的温室替换损坏的本模式存档。经典模式存档不受影响。建议先导出原始内容。', 'This replaces this mode’s damaged save with a new greenhouse. The classic save stays intact. Export the original first if needed.'],
  confirm: ['确认', 'Confirm'], rechallengeTitle: ['重新挑战原始温室？', 'Rechallenge the original greenhouse?'], rechallengeBody: ['本模式进度和已保留事实将从起点重开，不会自动请求模型。', 'This mode’s progress and retained fact restart from baseline. No model request is made automatically.'],
  interrupted: ['上次规划因页面关闭或刷新中断。已施工进度已恢复；需要重新发起规划，模型私密对话不会续跑。', 'The previous planning job was interrupted. Committed progress is restored. Start a new plan; private model turns are not resumed.'],
  cancelled: ['规划已取消，已施工的世界保持原样。', 'Planning cancelled. Committed progress is unchanged.'],
  modelError: ['本次未得到可用的审核方案。已施工进度不变，可重试或手动施工。', 'No usable reviewed proposal was returned. Committed progress is unchanged. Retry or build manually.'],
  networkError: ['连接中断或服务不可用。进度保留，可重试。', 'Connection lost or service unavailable. Progress is preserved; you can retry.'], busy: ['服务正在处理其他规划，请稍后再试。', 'The server is handling other plans. Try again shortly.'],
  stale: ['当前世界或方案版本已改变，请重新查看后操作。', 'The world or proposal version changed. Inspect it again before acting.'],
  'insufficient-material': ['材料不足，不能同时完成这些操作。', 'Insufficient material for these operations.'], 'insufficient-power': ['电量不足。', 'Insufficient power.'], precondition: ['前置条件尚未满足。', 'Preconditions are not met.'], 'conflicting-operations': ['等待不能与其他操作同选，操作也不能重复。', 'Waiting must be used alone; duplicate operations are not allowed.'], 'invalid-operations': ['请选择一至两个操作。', 'Choose one or two operations.'], 'world-closed': ['本轮已结束，不能继续施工。', 'This cycle is closed to construction.'],
  technical: ['技术详情', 'Technical details'], teammate: ['成员', 'Members'], simulations: ['试运行', 'Simulations'], requests: ['模型调用', 'Model calls'], seconds: ['秒', 's'],
  noMembers: ['尚未发起协作', 'No collaboration started'], coordinator: ['协调者', 'Coordinator'], member: ['成员', 'Member'],
  tool_simulate: ['试运行', 'Simulation'], tool_review: ['互审', 'Peer review'], tool_propose: ['提交方案', 'Proposal'], tool_delegate: ['分派任务', 'Delegation'], tool_request_help: ['请求协助', 'Help request'], tool_publish: ['发布成果', 'Publication'], tool_share: ['共享成果', 'Sharing'], tool_observe: ['观察世界', 'Observation'], tool_catalogue: ['查看规则', 'Rule catalogue'], tool_inspect: ['查看成果', 'Inspect artifact'],
  success: ['通过', 'Passed'], blocked: ['被拦截', 'Blocked'], eventStarted: ['开始模型调用', 'Model call started'], eventCompleted: ['模型调用结束', 'Model call finished'], eventAdded: ['加入协作', 'Joined the swarm'], eventOther: ['任务事件', 'Task event'],
  readyHint: ['从目标开始，也可以先查看设施规则或手动试一回合。', 'Start with a goal, or inspect the facilities and try a manual round first.'],
  footer: ['独立实验模式 · 目前只有温室任务 · 源码可见，非商用许可', 'Independent experimental mode · One greenhouse mission · Source available, noncommercial license'],
};
export const copyFor = locale => {
  const index = locale === 'en' ? 1 : 0;
  return key => words[key]?.[index] ?? key;
};
export function factText(field, value, locale) {
  const en = locale === 'en';
  if (field === 'water') return en ? (value === 3 ? 'The water tank is full.' : 'The water tank is empty.') : (value === 3 ? '水箱是满的。' : '水箱是空的。');
  if (field === 'power') return en ? `There are ${value} units of power.` : `电量是 ${value}。`;
  if (field === 'pump') return en ? (value ? 'The pump is repaired.' : 'The pump is broken.') : (value ? '水泵已修复。' : '水泵未修复。');
  if (field === 'lamp') return en ? (value ? 'The grow lamp is repaired.' : 'The grow lamp is broken.') : (value ? '育苗灯已修复。' : '育苗灯未修复。');
  return en ? (value ? 'The seedling is blooming.' : 'The seedling is not blooming.') : (value ? '幼苗已开花。' : '幼苗未开花。');
}
export function fieldValue(field, value, locale) {
  const t = copyFor(locale);
  return ['pump', 'lamp'].includes(field) ? t(value ? 'working' : 'broken') : field === 'bloom' ? t(value ? 'flower' : 'seedling') : String(value);
}
export function actionRequirement(id, t) { return t({ repair_pump: 'req_pump0', repair_lamp: 'req_lamp0', fill: 'req_pump1', grow: 'req_grow', wait: 'req_wait' }[id]); }
export function errorText(code, t) {
  if (code === 'MODEL_UNAVAILABLE') return t('offlineBody');
  if (code === 'SWARM_BUSY') return t('busy');
  if (code === 'INTERRUPTED') return t('interrupted');
  if (code === 'NETWORK_ERROR') return t('networkError');
  if (code?.startsWith('stale-')) return t('stale');
  return t(code) === code || !code ? t('modelError') : t(code);
}
