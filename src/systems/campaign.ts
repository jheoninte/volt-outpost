import { CAMPAIGN } from '../config/campaign';
import { validCheckpoint, type GameCheckpoint } from './game';

export const CAMPAIGN_STORAGE_KEY = 'volt-campaign-v1';
export const CAMPAIGN_BACKUP_KEY = `${CAMPAIGN_STORAGE_KEY}.backup`;
let lastSequence = 0;
export interface CampaignProgress {
  version: 1;
  unlocked: number;
  selected: number;
  best: number[];
  checkpoint: { stage: number; state: GameCheckpoint } | null;
  pendingCommercial: boolean;
  nextScrapBoost: boolean;
}
export function freshProgress(): CampaignProgress {
  return { version: 1, unlocked: 0, selected: 0, best: CAMPAIGN.stages.map(() => 0), checkpoint: null, pendingCommercial: false, nextScrapBoost: false };
}
function normalizeProgress(raw: unknown): CampaignProgress | null {
    const value = raw as CampaignProgress | null;
    if (!value || value.version !== 1 || !Number.isInteger(value.unlocked) || value.unlocked < 0 || value.unlocked >= CAMPAIGN.stages.length ||
      !Number.isInteger(value.selected) || value.selected < 0 || value.selected > value.unlocked ||
      !Array.isArray(value.best) || value.best.length !== CAMPAIGN.stages.length || value.best.some((n: unknown) => typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 100)) return null;
    const result = freshProgress();
    result.unlocked = value.unlocked; result.selected = value.selected; result.best = value.best.slice();
    result.pendingCommercial = value.pendingCommercial === true;
    result.nextScrapBoost = value.nextScrapBoost === true;
    const cp = value.checkpoint;
    if (cp && Number.isInteger(cp.stage) && cp.stage >= 0 && cp.stage <= result.unlocked && validCheckpoint(cp.state)) result.checkpoint = cp;
    return result;
}
// Integrity check catches damaged local records. This is not purchase validation or anti-cheat.
function checksum(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
function readRecord(storage: Pick<Storage, 'getItem'>, key: string): { state: CampaignProgress; sequence: number } | null {
  try {
    const text = storage.getItem(key);
    if (!text || text.length > 1_000_000) return null;
    const record = JSON.parse(text);
    if (record?.format === 2) {
      if (!Number.isSafeInteger(record.sequence) || record.sequence < 1 || typeof record.data !== 'string' ||
        record.checksum !== checksum(`${record.sequence}:${record.data}`)) return null;
      const state = normalizeProgress(JSON.parse(record.data));
      return state ? { state, sequence: record.sequence } : null;
    }
    const legacy = normalizeProgress(record);
    return legacy ? { state: legacy, sequence: 0 } : null;
  } catch { return null; }
}
export function readProgress(storage: Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>): CampaignProgress {
  const primary = readRecord(storage, CAMPAIGN_STORAGE_KEY), backup = readRecord(storage, CAMPAIGN_BACKUP_KEY);
  const latest = backup && (!primary || backup.sequence > primary.sequence) ? backup : primary;
  if (!latest) return freshProgress();
  lastSequence = Math.max(lastSequence, latest.sequence);
  // Rebuild a damaged/stale slot immediately. Resuming an existing sector need
  // not create a new checkpoint, so waiting for the next save leaves one copy.
  if (storage.setItem && (!primary || !backup || primary.sequence !== backup.sequence)) {
    writeProgress(storage as Pick<Storage, 'getItem' | 'setItem'>, latest.state);
  }
  return latest.state;
}
export function writeProgress(storage: Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'getItem'>>, progress: CampaignProgress): boolean {
  try {
    if (!normalizeProgress(progress) || (progress.checkpoint && !validCheckpoint(progress.checkpoint.state))) return false;
    if (storage.getItem) {
      const readable = storage as Pick<Storage, 'getItem'>;
      lastSequence = Math.max(lastSequence, readRecord(readable, CAMPAIGN_STORAGE_KEY)?.sequence ?? 0, readRecord(readable, CAMPAIGN_BACKUP_KEY)?.sequence ?? 0);
    }
    const sequence = ++lastSequence, data = JSON.stringify(progress);
    const record = JSON.stringify({ format: 2, sequence, checksum: checksum(`${sequence}:${data}`), data });
    let saved = false;
    for (const key of [CAMPAIGN_STORAGE_KEY, CAMPAIGN_BACKUP_KEY]) {
      try { storage.setItem(key, record); saved = true; } catch { /* A second slot can survive a partial storage failure. */ }
    }
    return saved;
  } catch { return false; }
}
export function completeStage(progress: CampaignProgress, stage: number, healthPercent: number): boolean {
  if (!Number.isInteger(stage) || stage < 0 || stage > progress.unlocked || !Number.isFinite(healthPercent)) return false;
  progress.best[stage] = Math.max(progress.best[stage], Math.max(1, Math.min(100, Math.ceil(healthPercent))));
  progress.unlocked = Math.min(CAMPAIGN.stages.length - 1, Math.max(progress.unlocked, stage + 1));
  progress.checkpoint = null;
  progress.pendingCommercial = true;
  return true;
}
