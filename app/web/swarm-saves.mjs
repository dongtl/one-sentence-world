// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 Dong.
import { WorldController, PRIORITIES } from '../swarm/controller.mjs';
import { exactKeys } from '../swarm/world.mjs';
import { publicSwarmEvent, publicSwarmReport } from '../swarm/public.mjs';

export const SWARM_SAVE_KEY = 'one-sentence-world/swarm/1';
export const SWARM_BACKUP_KEY = 'one-sentence-world/swarm-backup/1';
const MAX_SAVE = 1500000;
export function publicSwarmJob(job = {}) {
  const status = ['idle', 'running', 'ready', 'failed', 'cancelled', 'interrupted'].includes(job.status) ? job.status : 'idle';
  const events = Array.isArray(job.events) && job.events.length <= 512 ? job.events.map(publicSwarmEvent) : [];
  return { status, events, report: job.report ? publicSwarmReport(job.report) : null,
    error: typeof job.error === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(job.error) ? job.error : null,
    priority: PRIORITIES.includes(job.priority) ? job.priority : 'bloom',
    startedAt: Number.isSafeInteger(job.startedAt) && job.startedAt >= 0 ? job.startedAt : 0,
    elapsedMs: Number.isFinite(job.elapsedMs) && job.elapsedMs >= 0 ? Math.min(job.elapsedMs, 90000) : 0 };
}
function parseSave(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_SAVE) throw new Error('invalid-swarm-save');
  const data = JSON.parse(raw);
  if (!exactKeys(data, ['schema', 'controller', 'job']) || data.schema !== 1) throw new Error('invalid-swarm-save');
  return { controller: WorldController.restore(data.controller), job: publicSwarmJob(data.job) };
}
export function serializeSwarmSave(controller, job, { maxLength = Infinity } = {}) {
  const snapshot = WorldController.restore(controller).snapshot();
  const raw = JSON.stringify({ schema: 1, controller: snapshot, job: publicSwarmJob(job) });
  if (raw.length > maxLength) throw new Error('swarm-save-too-large');
  return raw;
}
export function readSwarmSave(storage) {
  if (typeof storage?.getItem !== 'function' || typeof storage?.setItem !== 'function') return { status: 'unavailable' };
  let raw; let backup;
  try { raw = storage.getItem(SWARM_SAVE_KEY); } catch { return { status: 'unavailable' }; }
  try { const text = storage.getItem(SWARM_BACKUP_KEY); if (text) backup = parseSave(text); } catch {}
  if (raw === null) return { status: 'new', backup };
  try { return { status: 'saved', raw, backup, ...parseSave(raw) }; }
  catch { return { status: 'corrupt', raw, backup }; }
}
export function writeSwarmSave(storage, controller, job, options = {}) {
  if (typeof storage?.getItem !== 'function' || typeof storage?.setItem !== 'function') return { ok: false, status: 'unavailable' };
  let raw;
  try { raw = serializeSwarmSave(controller, job, { maxLength: MAX_SAVE }); } catch { return { ok: false, status: 'invalid' }; }
  try {
    const previous = storage.getItem(SWARM_SAVE_KEY);
    if (Object.hasOwn(options, 'expectedRaw') && previous !== options.expectedRaw) return { ok: false, status: 'conflict' };
    if (previous !== null) {
      let valid = false; try { parseSave(previous); valid = true; } catch {}
      if (valid) storage.setItem(SWARM_BACKUP_KEY, previous);
    }
    storage.setItem(SWARM_SAVE_KEY, raw);
    return { ok: true, status: 'saved', raw };
  } catch (error) { return { ok: false, status: error.name === 'QuotaExceededError' ? 'quota' : 'unavailable' }; }
}
