import { appendFileSync, writeFileSync } from 'fs';
import { join } from 'path';

let logFile = null;

export function initLogger(runDir) {
  logFile = join(runDir, '_log.txt');
  writeFileSync(logFile, `Notion backup — ${new Date().toISOString()}\n${'─'.repeat(60)}\n`);
}

export function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  if (logFile) appendFileSync(logFile, line + '\n');
}

export function logError(msg, err) {
  const line = `[${new Date().toISOString()}] ERROR ${msg}: ${err?.message ?? err}`;
  console.error(line);
  if (logFile) appendFileSync(logFile, line + '\n');
}

export function logSummary(stats) {
  const lines = [
    '',
    '─'.repeat(60),
    `Pages exported:       ${stats.pagesOk}`,
    `Attachments saved:    ${stats.attachments}`,
    `Pages failed:         ${stats.pagesFailed}`,
    `Duration:             ${stats.durationMs}ms`,
  ].join('\n');
  console.log(lines);
  if (logFile) appendFileSync(logFile, lines + '\n');
}
