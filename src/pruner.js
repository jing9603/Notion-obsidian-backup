import { readdirSync, rmSync, statSync } from 'fs';
import { join } from 'path';
import { log } from './logger.js';

export function pruneOldBackups(backupRoot, retentionDays) {
  if (!retentionDays) return;
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;

  let pruned = 0;
  for (const entry of readdirSync(backupRoot)) {
    const full = join(backupRoot, entry);
    const mtime = statSync(full).mtimeMs;
    if (mtime < cutoff) {
      rmSync(full, { recursive: true, force: true });
      pruned++;
    }
  }
  if (pruned > 0) log(`Pruned ${pruned} old backup(s) older than ${retentionDays} days`);
}
