# Puzzle director and quality gates — v0.8.0

The user approved continuing the architecture rewrite after the repetition audit: 200 offline rooms had one two-operation interaction structure, and two successful model rooms merely added a power cost to that same chain. The required outcome is sustained differences in player reasoning, an actual model design role, increasing challenge, and inspectable run records.

## Approach

Keep the current deterministic engine, declarative rules, independent solver, carried-object identity, audio, bilingual UI and save protection. Introduce a new opt-in generation path, `qualityVersion: 1`, over protocol 2. The shipped frontend always requests it; old API callers and saved rooms remain readable. The 0.7 generic checker/latch path remains only for legacy requests, not a fallback of the new path.

The designer submits a compact original puzzle program: bilingual challenge brief, resource starts, bounded extra fields, devices with conditional state transformations, exit conditions, and an outgoing device fact. It may compose arbitrary supported conditions/effects across devices; it is not asked to edit a reference room or retain an existing operation chain. A compiler supplies identifiers, carried-object identity, a valid small layout, bilingual room data and drawing briefs. The model remains responsible for the actual interaction rules and challenge. No executable generated code, asset download, or third-party artwork is accepted.

The alternative of changing models or merely asking for more variety leaves the scaffold and acceptance error intact. A bank of fixed authored rooms would demonstrate variety but would not satisfy the intended model design role. We instead use model-authored declarative programs plus a separately labeled bounded procedural program synthesizer for offline/recovery play.

## Program contract

`programVersion: 1`; `title`, `intro`, and `challenge` are `{zh,en}` strings. Challenge describes the player's tradeoff/order/timing problem; it is an inspectable design artifact, not private chain of thought. `water` and `power` remain 0–3 resources. The reserved `memory` alias resolves to the existing carried field and retains its definition, identity, label and appearance. Defaults differ from the carried value.

Programs declare at most 6 additional fields (total room fields still at most 9), at most 6 active devices and at most 4 ordered actions per device. Actions use existing bounded `when`, `set`, `add`; timers are at most 2 and values at most 12. The outgoing fact binds a new boolean device/field, changes during the verified solution, and replaces the previous sentence. Full validated English facts up to 240 characters remain intact. Bilingual action feedback and device hints must describe actual costs/conditions.

The compiler supports compact open/ring/split layouts or validated available coordinates, preserves distinct reachable floor positions, and includes the carried subject. At most 3 custom art recipes per room, including inherited appearance. A new outgoing/control device receives an actual drawing task when required; accepted recipes may be reused. Model source is recorded only after model rules and any required drawings actually pass.

## Gameplay quality evidence

In addition to the current schema/identity/solver/no-memory checks, explore the actual reachable state graph with the actual engine. A budget of 16,000 states is a limit on evidence, not permission to label an incomplete search as exhaustive. Stop expansion at victory. Record reachable actions, backward goal reachability, resource pressure, reversible actions, timing use, and meaningful action alternatives. Collapse pure walking when measuring player decisions; walking distance alone is not difficulty.

Every new generated room needs at least 3 successful interactions and an independently witnessed consequential choice, resource/order constraint or timing decision. The old two-button chain and its added-cost variant must fail. Later target tiers require more than a longer corridor or extra mandatory buttons. Choice evidence must refer to actual reachable engine states and action outcomes; model-declared scores do not count.

Canonicalize used field/action/dependency structure independently of names, drawings, JSON key order and coordinates. Exclude unused decoration and unreachable actions. Store a compact invariant mechanics fingerprint plus an optimal-strategy/profile signature. Exact mechanics repeats in the last 20 rooms are rejected; near-term repeated strategies/profile dominance cause redesign. Navigation/timing evidence remains separate so meaningful timed route changes are not flattened indiscriminately.

The director selects underrepresented mechanic combinations and target tiers from history: resource allocation, conversion/recharge, reversible routing, ordering and timing. These are constraints for a creative program, not fixed maps or solved paths. The procedural fallback composes the same primitives, samples parameters and dependencies, and passes the same quality gates. It is finite and honestly labeled; it is not an infinite originality claim.

Acceptance requires a continuous 20-room offline proof run with multiple observed mechanic/strategy profiles and no disguised checker chain, plus a continuous live-model run reporting source and quality for every room. Fallback deliveries never count as model successes. Neither solver metrics nor a 20-room run prove subjective enjoyment; actual player feedback remains necessary.

## Runtime and persistence

History is optional under the existing format-2 browser save and uses at most 20 compact bounded entries. Loading older saves never writes. The existing protocol-2 exact-signature list remains bounded to 6 for compatibility. New successful transitions attach verified quality evidence, challenge brief, provenance and diagnostic id; malformed optional history is safely ignored without discarding core progress. A forged source/quality label cannot replace local rule/quality/replay checks.

The server validates the new request flag/history within the existing 64,000-byte input limit. New design/quality progress appears in Chinese and English. A visible diagnostic export downloads the player's own current room, facts, verification and compact history without model keys or automatic uploads. Full submitted programs, stage results, rejections, fallback reasons and quality evidence are persisted for actual server-side requests under ignored `work/generation-runs/`; browser-only disconnected recovery remains in the exported browser record.

Logs whitelist gameplay fields; do not log environment variables, request headers, API keys, cookies or arbitrary player phrases. Bound record size and use bounded rotating files. A logging failure must not corrupt a solved room or progress. Logs and traces never become tracked publication files.

CLI startup optionally loads the project's existing `.env` without overwriting already supplied environment variables. Module imports/tests do not implicitly load credentials. This fixes the observed 4173-offline/4175-model startup confusion. Health responses identify the supported generation version and whether a provider is configured, without disclosing secrets. Preserve origins and all user saves when refreshing the preview service.

## Verification and release

TDD tests cover fingerprint rename/reorder/coordinate resistance, old-chain rejection, incomplete searches, real decision witnesses, safe compilation, all carried values including false/zero, honest fallback, 20-room synthesis, model proposal/repair and rendering, old request compatibility, logger redaction/rotation/failure, request size and forged quality metadata, and loading old saves without writes.

Owned headless profiles verify current teaching, model/offline labels, challenge/quality display, export, audio, and zh/en layouts at 1440/390/320px. No computer-use or access to the player's daily browser. HiveScope remains untouched. All existing checks run before release; one fresh whole-branch reviewer checks the finished implementation and the actual continuous-generation evidence. Keep original noncommercial license/copyright and source attribution.
