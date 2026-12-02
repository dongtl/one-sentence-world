// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.

export function readState(room, state) {
  if (!Number.isInteger(state?.x) || !Number.isInteger(state?.y) ||
      state.x < 0 || state.y < 0 || room.grid[state.y]?.[state.x] == null ||
      room.grid[state.y][state.x] === '#' ||
      room.objects.some(object => object.at[0] === state.x && object.at[1] === state.y) ||
      !Number.isInteger(state.turn) || state.turn < 0 || typeof state.won !== 'boolean') return null;
  const values = {};
  for (const [field, definition] of Object.entries(room.fields)) {
    const value = state.values?.[field];
    if (!Number.isInteger(value) || value < 0 || value > definition.max) return null;
    values[field] = value;
  }
  return { x: state.x, y: state.y, turn: state.turn, won: state.won, values };
}
