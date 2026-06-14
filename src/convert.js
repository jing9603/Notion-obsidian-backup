import { NotionToMarkdown } from 'notion-to-md';
import { withRetry } from './notion.js';
import { rewriteAttachments } from './attachments.js';

let n2m;

export function initConverter(notionClient) {
  n2m = new NotionToMarkdown({ notionClient });
}

// Rewrite https://notion.so/<slug>-<id32> and https://www.notion.so/... links to [[wikilinks]].
function rewriteInternalLinks(markdown, pageIndex) {
  // Notion page URLs end with 32 hex chars (the page ID without hyphens)
  return markdown.replace(
    /https?:\/\/(?:www\.)?notion\.so\/[^\s)"]*?([a-f0-9]{32})/gi,
    (match, rawId) => {
      // Normalise to hyphenated UUID format used by the Notion SDK
      const id = [
        rawId.slice(0, 8),
        rawId.slice(8, 12),
        rawId.slice(12, 16),
        rawId.slice(16, 20),
        rawId.slice(20),
      ].join('-');
      const entry = pageIndex.get(id);
      return entry ? `[[${entry.slug}]]` : match;
    }
  );
}

export async function convertPage(pageId, pageIndex, attachmentsDir) {
  const blocks = await withRetry(
    () => n2m.pageToMarkdown(pageId),
    `convert ${pageId}`
  );
  const raw = n2m.toMarkdownString(blocks)?.parent ?? '';

  const withLinks = rewriteInternalLinks(raw, pageIndex);
  const withAssets = await rewriteAttachments(withLinks, attachmentsDir);
  return withAssets;
}
