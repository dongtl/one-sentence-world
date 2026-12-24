# Approaching timed devices

## Player problem

In nine offline battery runs, 5 of the 24 timed three-station reconstructions failed when players used the normal device buttons in the verified order. The nearest square can be on the wrong side of a wall. A legal approach can be equally close, or longer in the first leg and still save time overall. For seed 29011, room 26, arriving at the stabilizer on (7,1) leaves no time to use the seal, while (6,2) leaves two turns there. In four other cases the tuner or stabilizer must be approached from a different side.

## Design

Keep the memory decision intact. Plan an approach only for an unambiguous one-way clock sequence on a static floor with a starter, an intermediate operation and a final gate. Infer the dependencies from validated actions, independently of the room name, art, station numbers, field aliases, or a saved solution. Try the normal walk first. If it would prevent the timed finish, compare the possible standing squares with real moves and projected operations. Stop at the first suitable approach. Prefer the shortest usable approach to the selected device. Use the same arrival in the map, catalogue, preview and executed walk. A projected operation never changes the game.

The player still picks the next device and performs every operation. If already adjacent, keep the existing operation and offer a separate walk to a better side when one is proven. Keep explicit tile movement, keyboard controls, free choices, expired or impossible chains, exact-time beats and terrain-dependent routes intact. No timer extensions, new facts, automatic resets, or changes to the generator or save format.

## Verification

Use the five original seeds and nine independent histories, old and current snapshots, an isolated replayable example and ordinary timed controls. Test undo, arrival, depleted clocks, branch choices, direct tile walks, checkpoint reload, both languages, all palettes and phone and short layouts. Use synthetic states and a local disposable test runner. Never contact a paid provider or use a personal session.
