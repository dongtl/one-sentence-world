// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import {isDeepStrictEqual} from 'node:util';
const jobId=job=>job.context+'/'+job.requestedThinking;
// A shared index/seed is context, never an identity for a model run.
export function selectRepairDraft({recipient,artifact,records,donor,donorArtifact}){
  if(Boolean(donor)!==Boolean(donorArtifact))throw Error('Explicit donor and artifact are both required');
  if(donor&&(donor.context!==recipient.context||!isDeepStrictEqual(artifact.request,donorArtifact.request)))throw Error('Donor context differs from recipient context');
  const sourceArtifact=donorArtifact??artifact,sourceJob=donor??recipient;
  const record=records.find(row=>row.id===sourceArtifact.level.diagnosticId);
  if(!record||record.index!==artifact.request.index||record.seed!==artifact.request.seed)throw Error('No exact diagnostic record for retained draft');
  const drafts=(record.programs??[]).map((entry,index)=>({entry,index})).filter(({entry})=>entry.compiled&&entry.program);
  const selected=drafts.at(-1);if(!selected)throw Error('No retained model draft in this job; an explicit same-context donor is required');
  return {program:structuredClone(selected.entry.program),provenance:{
    donorJob:jobId(sourceJob),recipientJob:jobId(recipient),draftDiagnosticId:record.id,
    recipientDiagnosticId:artifact.level.diagnosticId,draftAttempt:selected.entry.attempt??selected.index+1,
    transfer:jobId(sourceJob)!==jobId(recipient)
  }};
}
