// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import { publicSwarmEvent, publicSwarmReport } from '../swarm/public.mjs';
import { WorldController } from '../swarm/controller.mjs';

export const swarmClientError = code => Object.assign(new Error(code), { code, ...(code === 'CANCELLED' && { name: 'AbortError' }) });
export async function requestSwarmPlan({ snapshot, text, priority = 'bloom', signal, onEvent = () => {}, fetcher = fetch, url = '/api/swarm' }) {
  let response;
  try {
    response = await fetcher(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
      body: JSON.stringify({ protocolVersion: 1, snapshot, text, priority }), signal });
  } catch { throw swarmClientError(signal?.aborted ? 'CANCELLED' : 'NETWORK_ERROR'); }
  if (!response.ok) {
    let code = 'NETWORK_ERROR';
    try { const data = await response.json(); if (['INVALID_INPUT', 'INVALID_SNAPSHOT', 'MODEL_UNAVAILABLE', 'SWARM_BUSY', 'WORLD_CLOSED', 'CANCELLED'].includes(data.code)) code = data.code; } catch {}
    throw swarmClientError(code);
  }
  if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) throw swarmClientError('MALFORMED_STREAM');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = ''; let size = 0; let count = 0; let result = null;
  function line(value) {
    if (!value.trim()) return;
    if (++count > 512 || result) throw swarmClientError('MALFORMED_STREAM');
    let item;
    try { item = JSON.parse(value); } catch { throw swarmClientError('MALFORMED_STREAM'); }
    if (item.type === 'progress') { try { onEvent(publicSwarmEvent(item.event)); } catch { throw swarmClientError('MALFORMED_STREAM'); } }
    else if (item.type === 'error') throw swarmClientError(['CANCELLED', 'SWARM_BUSY', 'MODEL_UNAVAILABLE'].includes(item.code) ? item.code : 'NETWORK_ERROR');
    else if (item.type === 'result' && item.protocolVersion === 1) {
      try { result = { protocolVersion: 1, report: publicSwarmReport(item.report), snapshot: WorldController.restore(item.snapshot).snapshot() }; }
      catch { throw swarmClientError('MALFORMED_STREAM'); }
    } else throw swarmClientError('MALFORMED_STREAM');
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1000000) throw swarmClientError('MALFORMED_STREAM');
      buffer += decoder.decode(value, { stream: true });
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) { line(buffer.slice(0, end)); buffer = buffer.slice(end + 1); }
    }
    buffer += decoder.decode();
    if (buffer.trim()) line(buffer);
    if (!result) throw swarmClientError('MALFORMED_STREAM');
    return result;
  } catch (error) {
    void reader.cancel().catch(() => {});
    if (signal?.aborted) throw swarmClientError('CANCELLED');
    throw error.code ? error : swarmClientError('NETWORK_ERROR');
  } finally { reader.releaseLock(); }
}
