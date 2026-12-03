// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {validateRoom} from '../game/schema.mjs';
import {readPuzzleHistory} from '../game/puzzle-quality.mjs';
import {readState} from '../game/state.mjs';
import {projectFact,projectVerification,projectRoom} from '../game/diagnostic-data.mjs';
export function buildRunDiagnostic(run){
  const room=validateRoom(run.room),verification=run.verification;
  return {diagnosticVersion:1,qualityVersion:verification?.qualityVersion??0,index:run.index,seed:run.seed,
    room:projectRoom(room),current:readState(room,run.current),startFact:run.startFact?projectFact(run.startFact):null,
    history:readPuzzleHistory(run.puzzleHistory),verification:verification?projectVerification(verification):null};
}
