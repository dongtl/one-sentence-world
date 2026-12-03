# Playtest iteration: legible experiments and a player-directed AI

## Intent and authority

The user asked us to play the game, find problems, and modify it toward the quality of a commercial creative game with deep AI involvement. They handed implementation choices to us. This is one bounded iteration of the existing one-true-fact game; the following choices are the implementer's proposals within that instruction, not claims of separately approved features. No new payment system, license change, franchise imitation, or new core genre.

## Observed baseline (v0.8.0, independent headless profile)

- Played the greenhouse through its reset and flower exit using only visible instructions.
- Played the first live-generated room by reading the device hints, collecting, processing, completing its regulator and walking out. Entered the second room. Both were procedural fallbacks; both were called regulator control rooms with the same collection/processing/output frame.
- At 1440x1100 the inspector and its action were below the initial viewport. Audio and repeated introductory text dominated the top.
- Only water and power were visible. The first room's 8-turn processing window was absent from the HUD; the next room's A/B selector was described as an ordinary off/on device. Intermediate progress did not update the generic “Open the exit” mission.
- Actions offered no exact conditions/effect preview. Experiments could spend scarce resources with no undo, and recovery meant restarting the room.
- Generation feedback was in a collapsed memory section. The screen appeared to remain at the old completed room during a long model attempt.
- Player choices selected a carried fact but did not specify what kind of problem the AI should build. AI was mostly a background room generator.

## Approaches

1. Cosmetic polish and additional story: inexpensive, but it leaves the opaque state and player/AI disconnect intact.
2. Add a real-time AI character: can add dialogue, but does not fix unreadable machine rules or prove that the model changes play.
3. Make the game an understandable experiment with a player-directed AI designer: show authoritative rule/state feedback, allow undo and optional progressive hints, and let the player give the next AI room an enforceable mechanic contract plus optional inspiration. **Chosen by implementer**, because it preserves the core and makes AI's rule-writing inspectable in actual play.

## Scope and behavior

### A. Understand, experiment, recover

Use the actual engine rules rather than model prose as the source of truth. A new pure presentation module supplies localized field labels (water, power, timer owner, device progress, named mode/counter), exit requirements, current state, and per-action conditions/effects. Numeric multi-state fields must not be mislabeled simply “started”. Unknown extra fields receive stable readable local labels derived from the owning device; no raw namespaced identifiers in player UI.

Inspecting a device shows all its real branches, their current requirements and exact before/after effects including resource clamping and timer tick. Show which branch would execute when several match. Inspection itself consumes no turn. Walking still consumes turns; proximity is a separate requirement.

Playtest-driven clarification: optional bilingual semantic labels on extra fields are preserved by the compiler/schema and included in room translations. Older unlabelled rooms use owner-based fallback names. New model prompts and procedural programs provide meaningful labels.

Add undo for the last player command (one walk destination is one command), with a bounded 40-state history inside the current room. Persist it as optional save data, validate with the current room, ignore malformed optional history while keeping the main save, and clear it on fact reset, restart, next-room commit, new game or checkpoint return. It may recover from a room victory but never crosses a fact/world transition. Busy/modal states block undo. Existing saves load without mutation.

Add an optional 3-stage hint: goal/obstacle, useful next device, then concrete next interaction. Derive it from the actual current state using bounded engine search, including active clocks and walking. Do not invent a model explanation or expose the entire solver trace by default. On an unsolvable state tell the player to undo/restart; a search budget exhaustion must say analysis unavailable rather than claiming no solution. Hints never mutate state and are recomputed after a player command.

### B. Player-directed AI room

At a completed room, offer the next-room contract: automatic, resource tradeoff, reversible routing, or limited-turn timing. Store/transmit only a bounded version-1 contract; an optional 160-character inspiration is sent to the model as untrusted player content. It cannot change memory truth or engine limits. Do not persist/export the raw inspiration into saves, generation logs or diagnostics; clear it after a committed transition.

Extend quality targets so the selected mechanic is mandatory under the existing measured quality gate, both for real model programs and procedural recovery. The browser independently rechecks the same contract. Contract choices must not weaken interaction/choice, inheritance, drawing or novelty gates. No source claim from the player's text alone. Display the fulfilled mechanic and actual model/offline origin; explicitly state when inspiration could not be applied because recovery was procedural. Free-form inspiration is a creative brief, not a guarantee of arbitrary rule implementation.

Playtest-driven clarification: recovery includes a second, original prism-return grammar: charge on A, capture on B, return to A to open the seal with balanced resources. Its selector must be used at least twice on a winning route. Routing targets try this grammar as well as the older grammar; retain measured novelty/difficulty checks. This remains finite synthesis, never described as AI output.

AI continues to write full safe rule programs and draw new devices. Improve repair feedback by supplying actual initial values and program-alias reachable state (rather than only opaque compiler IDs) plus exact missing target data. Fix the title length mismatch (45 Chinese characters end-to-end). Do not enable hidden reasoning or claim to show model thought. Keep the existing 52-second budget and honest fallback.

### C. Usable play screen

Compact the audio bar and intro, move the device inspector alongside the mission in the desktop sidebar (before the memory panel), keep the map and current action visible in common desktop sizes, and keep logical order on 390/320 mobile screens. Add always-visible generation status outside collapsible panels, elapsed time and a cancel control using the existing abort path. Cancel preserves the current room/save and re-enables controls. Retain independent mute controls and local-only narration.

In generated rooms show concrete exit conditions and live relevant progress/timers; do not turn the mandatory tutorial into an automatic solver. Keep the AI/harness evidence collapsible and optional. Update Chinese and English copy and README usage; version 0.9.0 with limitations documented honestly.

## Architecture and constraints

Final review clarification: a selected reversible-route contract requires a relevant control that can change in both directions with the same other progress state, and is actually changed on the winning witness. One-use stages cannot masquerade as a mode by returning a bit to zero. A selected timing race requires a positive timer window that becomes unavailable at zero; waiting for an already-expired clock is insufficient. General legacy classification tags stay compatible.

The browser runs the entire next-room transaction, including independent replay/quality verification, in its own module Worker. The main thread relays the fixed next-room HTTP request and progress events, owns cancellation/worker termination, and commits only a completed verified result. No long search blocks the cancel button. Auto-translation of loaded saves stays in memory until an explicit game command saves.

- Existing dependency-free JavaScript/Node>=22, browser Canvas, safe JSON DSL. No new dependencies or generated executable code.
- Pure modules for game assistance/rule presentation and contract normalization/target binding. Keep the UI entry module changes mostly wiring.
- Existing server maximum two model requests, loopback and body checks, abort propagation, save atomicity/cross-tab checks, secret redaction and nested diagnostic projections remain.
- The direct inspiration input field is never persisted or projected into diagnostics. Model-created game text can naturally reuse its words and is saved with the room; describe this honestly in documentation instead of claiming that creative output cannot echo input.
- Existing `.env`, user saves and HiveScope remain untouched. Tests use our own browser/profile and local service. Keep source-available PolyForm Noncommercial 1.0.0, Dong copyright. No third-party art/audio.

## Acceptance and limits

- Before/after owned-browser playthroughs of tutorial plus at least two generated contracts; attempt at least one live model contract and record whether model or recovery actually supplied it.
- Engine-grounded tests for timer, mode/counter, overlapping branches, clamping, dead-end versus budget exhaustion, undo boundaries/malformed optional history, contract propagation/forged mismatch and inspiration exclusion.
- All existing tests, core demo, owned browser zh/en at desktop/390/320, audio checks; verify generation cancellation and refresh/undo/save compatibility.
- The result is a better playable prototype, not proof of commercial demand, infinite subjective novelty or stable model acceptance. Do not infer fun solely from fingerprints or test counts; report actual playtest observations.
