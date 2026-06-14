import { Client } from '@notionhq/client';
import { log } from './logger.js';

export function createClient(token) {
  return new Client({ auth: token });
}

// Fetch every page and database the integration can see, paginated.
export async function fetchAllPages(notion) {
  const results = [];
  let cursor;

  do {
    const res = await notion.search({
      filter: { value: 'page', property: 'object' },
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
    });
    results.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);

  const databases = [];
  let dbCursor;
  do {
    const res = await notion.search({
      filter: { value: 'database', property: 'object' },
      page_size: 100,
      ...(dbCursor ? { start_cursor: dbCursor } : {}),
    });
    databases.push(...res.results);
    dbCursor = res.has_more ? res.next_cursor : undefined;
  } while (dbCursor);

  log(`Found ${results.length} pages, ${databases.length} databases`);
  return { pages: results, databases };
}

// Retry wrapper: 3 attempts with 1s / 3s / 9s backoff.
export async function withRetry(fn, label) {
  const delays = [5000, 15000, 30000];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === delays.length) throw err;
      const wait = delays[attempt];
      log(`Retry ${attempt + 1} for ${label} after ${wait}ms (${err.message})`);
      await new Promise(r => setTimeout(r, wait));
    }
  }
}
