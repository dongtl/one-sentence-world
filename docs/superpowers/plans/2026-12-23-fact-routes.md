# One fact, different challenges

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the selected resource and amount change how the next room is solved.

**Architecture:** Derive a single challenge constraint from the carried fact and verified history. Use the same director for preview, server and browser verification. Keep user preference separate from the verified automatic result.

**Tech Stack:** Native JavaScript modules, Node test runner, isolated game fixtures.

**Spec:** [Let one retained resource change the challenge](../specs/2026-12-23-fact-routes-design.md)

## Global Constraints

Keep existing saves, both languages, three themes, the 128-candidate limit and one-fact rule. Use offline games, separate saves and simulated providers only.

## Review Focus

- Water and charge at the same exit should have distinct verified effects, including 0 and 3.
- A hand-picked mode always takes precedence and previews must reflect edits.
- An untrusted provider cannot bypass the selected challenge. Preview and cancel must never perform generation.
- Repeated choices and the absence of recent history should still work.
- Preserve in-room reset and older saves without inventing new verified labels.

### Task 1: Connect resource choices to verified gameplay

**Files:** app/game/director.mjs, puzzle-generator.mjs, puzzle-quality.mjs as needed, app/server/provider.mjs, app/web/ui.mjs, progression.mjs, assistance-ui.mjs, app/game/diagnostic-data.mjs, style.css, scripts/verify-puzzles.mjs, scripts/verify-fact-routes-ui.mjs, test/fact-routes.test.mjs, both READMEs and version files.

**Interfaces:** Use the existing directorTarget(context) and advanceRun verification boundary. Derive a resource route from a validated fact and history for labels and generation.

- [ ] Reproduce repeated successors from all four echo victories. Run node --test test/fact-routes.test.mjs before and after changes.
- [ ] Show distinct proofs with real offline replays. Test manual modes, repeated choices, old histories, mock design feedback and local validation.
- [ ] Exercise victory choices, cancel, switching modes, typed preview, reload and actual transitions in isolated private profiles. Keep both languages and all themes.
- [ ] Compare to the same offline histories. Document evidence, commit and run node --test. Review the whole change once.
