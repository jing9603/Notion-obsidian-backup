import { mkdirSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import slugify from 'slugify';

export function makeSlug(title) {
  return slugify(title || 'untitled', {
    lower: true,
    strict: true,   // strips non-ASCII
    trim: true,
  }).slice(0, 80) || 'untitled';
}

// Ensures the slug is unique within a seen-set (mutates the set).
export function uniqueSlug(base, seen) {
  let slug = base;
  let n = 2;
  while (seen.has(slug)) {
    slug = `${base}-${n++}`;
  }
  seen.add(slug);
  return slug;
}

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

export function buildFrontmatter(props) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      lines.push(`${k}: [${v.map(t => JSON.stringify(t)).join(', ')}]`);
    } else {
      lines.push(`${k}: ${JSON.stringify(String(v))}`);
    }
  }
  lines.push('---', '');
  return lines.join('\n');
}

export function writePage(filePath, frontmatter, markdown) {
  ensureDir(dirname(filePath));
  writeFileSync(filePath, frontmatter + markdown, 'utf8');
}

// Build a date-stamped run folder, adding a numeric suffix if it already exists.
export function createRunDir(backupRoot) {
  const date = new Date().toISOString().slice(0, 10);
  let dir = join(backupRoot, date);
  let n = 2;
  while (existsSync(dir)) {
    dir = join(backupRoot, `${date}-${n++}`);
  }
  ensureDir(dir);
  return dir;
}
