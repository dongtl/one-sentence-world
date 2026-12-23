# Route forecast implementation plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution. Steps use checkbox tracking.

**Goal** Give players an accurate preview before walking and a receipt for actual changes afterwards.

**Architecture** Use one movement search based on advance for both the displayed path and click-to-walk. Evaluate the selected device at the arrival state. Paint the route under the player and keep the forecast in the inspector.

**Tech Stack** Node >=22, native modules, Canvas and the owned offline browser.

**Spec** [Route forecast](../specs/2026-12-04-route-forecast-design.md)

## Global Constraints

Retain both languages, three themes, undo, keyboard, compact header and existing saves. No new assets, dependencies, model requests or persisted forecast.

## Review Focus

- A timer may expire on the final step or unlock a different operation.
- A water crossing may close or send the player back mid-route.
- A device beside a winning exit must not silently finish the room.
- Selecting another device, undoing, interrupting or winning must remove stale predictions.
- A short or narrow viewport must still expose the action and the cost in both languages.

### Task 1: Preview and execute the same walk

**Files** Update app/game/assistance.mjs, app/web/{ui,assistance-ui,visuals}.mjs, index.html, style.css, both READMEs, scripts/verify-gameplay-ui.mjs. Add app/game/navigation.mjs and test/navigation.test.mjs.

**Interfaces** planWalk(room,state,target,adjacent=false) returns null or {actions,tiles,arrival}. deviceRules(room,state,id,locale) uses arrival for remote actions. The state stays immutable.

- [ ] Test the timer fixture from (6,3) and (6,2), expecting four steps with one turn left and five steps with zero. Check blocked water, exit and branch changes. Run `node --test test/navigation.test.mjs` and confirm the misleading preview fails.
- [ ] Exercise selection, preview, saved bytes, operation receipt, undo and a narrow layout through `node scripts/verify-gameplay-ui.mjs`. Observe failure on the old page.
- [ ] Share route planning, use arrival in the inspector, draw the chosen path and show actual field changes. Update both guides.
- [ ] Repeat both commands, run `node scripts/verify-viewport.mjs`, inspect rendered screenshots and run `node --test`. Expect zero failures.
- [ ] Commit the verified changes and review against a965356 before integration.
