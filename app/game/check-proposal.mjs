// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {compilePuzzle} from './puzzle-program.mjs';
import {checkSkylinePlan} from './puzzle-skyline.mjs';
import {checkFreightPlan} from './puzzle-freight.mjs';
import {checkPlotterPlan} from './puzzle-plotter.mjs';
import {checkLiftPlan} from './puzzle-lifts.mjs';

// Apply the same guards to incoming full programs, expanded repairs and
// independently recompiled client responses before trusting the design.
export function checkProposal(program,context){
  let plan=compilePuzzle(program,context);
  for(const check of [checkSkylinePlan,checkFreightPlan,checkPlotterPlan,checkLiftPlan])plan=check(plan,context);
  return plan;
}
