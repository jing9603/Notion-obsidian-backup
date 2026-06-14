import 'dotenv/config';
import { join } from 'path';
import pLimit from 'p-limit';

import { createClient, fetchAllPages, withRetry } from './notion.js';
import { initConverter, convertPage } from './convert.js';
import { initAttachmentsDir, getAttachmentCount } from './attachments.js';
import { createRunDir, makeSlug, uniqueSlug, buildFrontmatter, writePage, ensureDir } from './vault.js';
import { pruneOldBackups } from './pruner.js';
import { initLogger, log, logError, logSummary, appendRunHistory } from './logger.js';

// ── Validation ──────────────────────────────────────────────────────────────

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const BACKUP_ROOT  = process.env.BACKUP_ROOT;
const RETENTION    = process.env.RETENTION_DAYS ? Number(process.env.RETENTION_DAYS) : null;

if (!NOTION_TOKEN) { console.error('NOTION_TOKEN is not set in .env'); process.exit(1); }
if (!BACKUP_ROOT)  { console.error('BACKUP_ROOT is not set in .env');  process.exit(1); }

// ── Helpers ──────────────────────────────────────────────────────────────────

function getPageTitle(page) {
  if (page.object === 'database') {
    return page.title?.[0]?.plain_text ?? 'Untitled Database';
  }
  const titleProp = Object.values(page.properties ?? {}).find(p => p.type === 'title');
  return titleProp?.title?.[0]?.plain_text ?? 'Untitled';
}

function getPageTags(page) {
  const tags = [];
  for (const prop of Object.values(page.properties ?? {})) {
    if (prop.type === 'multi_select' && Array.isArray(prop.multi_select)) {
      tags.push(...prop.multi_select.map(s => s.name));
    }
  }
  return tags;
}

// Resolve a page's parent folder path using the index.
function resolveParentPath(page, pageIndex, runDir) {
  const parent = page.parent;
  if (!parent) return runDir;

  if (parent.type === 'page_id') {
    const parentEntry = pageIndex.get(parent.page_id);
    if (parentEntry) return join(parentEntry.folderPath, parentEntry.slug);
  }
  if (parent.type === 'database_id') {
    const dbEntry = pageIndex.get(parent.database_id);
    if (dbEntry) return join(dbEntry.folderPath, dbEntry.slug);
  }
  return runDir;
}

// ── Build page index ─────────────────────────────────────────────────────────

function buildPageIndex(pages, databases, runDir) {
  const index = new Map();
  const seenSlugs = new Set();

  // Index all items first with placeholder paths (resolved in a second pass)
  for (const item of [...pages, ...databases]) {
    const title = getPageTitle(item);
    const baseSlug = makeSlug(title);
    const slug = uniqueSlug(baseSlug, seenSlugs);
    index.set(item.id, {
      id: item.id,
      title,
      slug,
      folderPath: runDir,   // updated in second pass
      type: item.object,
      page: item,
    });
  }

  // Second pass: resolve actual folder paths now the index is populated
  for (const entry of index.values()) {
    entry.folderPath = resolveParentPath(entry.page, index, runDir);
  }

  return index;
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const start = Date.now();

  ensureDir(BACKUP_ROOT);
  const runDir = createRunDir(BACKUP_ROOT);
  initLogger(runDir);
  log(`Run dir: ${runDir}`);

  const notion = createClient(NOTION_TOKEN);
  initConverter(notion);
  const attachmentsDir = initAttachmentsDir(runDir);

  const { pages, databases } = await fetchAllPages(notion);
  const pageIndex = buildPageIndex(pages, databases, runDir);
  log(`Built page index with ${pageIndex.size} entries`);

  const limit = pLimit(1);
  let pagesOk = 0;
  let pagesFailed = 0;
  const failedPages = [];

  const allItems = [...pages, ...databases];

  await Promise.all(allItems.map(item => limit(async () => {
    const entry = pageIndex.get(item.id);
    if (!entry) return;

    try {
      const markdown = item.object === 'database'
        ? '' // databases become folders; rows are their own pages
        : await convertPage(item.id, pageIndex, attachmentsDir);

      const tags = getPageTags(item);
      const frontmatter = buildFrontmatter({
        title: entry.title,
        notion_id: item.id,
        created: item.created_time,
        edited: item.last_edited_time,
        source: `https://notion.so/${item.id.replaceAll('-', '')}`,
        ...(tags.length ? { tags } : {}),
      });

      const filePath = join(entry.folderPath, `${entry.slug}.md`);
      writePage(filePath, frontmatter, markdown);
      pagesOk++;
      log(`✓ ${entry.slug}`);
    } catch (err) {
      logError(`Failed: ${entry.slug} (${item.id})`, err);
      failedPages.push({ slug: entry.slug, id: item.id, error: err.message });
      pagesFailed++;
    }
  })));

  if (RETENTION) pruneOldBackups(BACKUP_ROOT, RETENTION);

  const stats = {
    pagesOk,
    pagesFailed,
    attachments: getAttachmentCount(),
    durationMs: Date.now() - start,
    failed: failedPages,
  };

  logSummary(stats);
  appendRunHistory(BACKUP_ROOT, { runDir, ...stats });

  if (pagesFailed > 0) process.exit(1);
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
