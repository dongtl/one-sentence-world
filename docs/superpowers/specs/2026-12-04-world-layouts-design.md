# A different trip after a reset

On seed 20261204 the twenty offline rooms shared three terrain grids, five unordered sets of working device positions and fourteen movement strings. All twenty passed the mechanical novelty test. A player could often repeat a previous walk from memory.

## Experience

Keep the greenhouse tutorial and any room already in a save intact. Starting with the next newly designed room, use the game seed, room number and the carried fact to lay out a small floor plan. The same choice should reconstruct the same plan. Two choices at a checkpoint should be able to open different passages. Preserve the 9 by 7 grid and the familiar entrance, exit and read-only resource locations. Keep the first upward step clear.

Dry rooms use walls with openings and connected approaches. In a crossing, walls funnel movement through one or two water tiles. A lift and the resource tools belong on the near bank. Calibration and completion belong on the far bank. Both banks must work even if all six allowed slots are occupied. Operating across the gap cannot bypass the crossing. A clock still consumes actual walking turns.

## Rules and compatibility

The model receives a concrete grid and legal slots and can assign devices to them. The program compiler and model guide share the same geometry. Keep the original four layouts and explicit coordinates for existing designs. Reject unsupported layouts, unreachable rules and missing crossing conditions. Offline retries can rearrange stations. Retain a bounded fallback if new placements cannot satisfy the time or cost budget. Only the ordinary engine proof can authorize a room.

Count terrain grids, unordered active positions and movement sequences separately. A different walk never overrides a rejected mechanic. Keep both languages, existing themes, save format, per-room diagnostics and the player’s one-sentence choice. Do not send raw player input to generate the layout.

## Acceptance

Compare twenty rooms with the same initial seed and carried bloom, reporting the actual results. Aim for at least twelve terrains, sixteen station sets and eighteen movement strings. Verify all four families, carried-fact necessity, reset and timed solutions, and counterfactual replays. Use a simulated model to test its contract without a paid request. Shorter or longer walks alone do not measure fun.
