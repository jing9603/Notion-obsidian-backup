import { createWriteStream, mkdirSync } from 'fs';
import { join, extname, basename } from 'path';
import { pipeline } from 'stream/promises';
import { log, logError } from './logger.js';

export function initAttachmentsDir(runDir) {
  const dir = join(runDir, 'attachments');
  mkdirSync(dir, { recursive: true });
  return dir;
}

let attachmentCount = 0;

// Download a URL to the attachments dir and return the relative path to use in markdown.
export async function downloadAttachment(url, attachmentsDir) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const ext = extname(new URL(url).pathname) || '.bin';
    const filename = `attachment-${++attachmentCount}${ext}`;
    const dest = join(attachmentsDir, filename);

    await pipeline(res.body, createWriteStream(dest));
    return `attachments/${filename}`;
  } catch (err) {
    logError(`Failed to download ${url}`, err);
    return url; // fall back to original URL
  }
}

// Replace all image/file URLs in markdown with downloaded local paths.
export async function rewriteAttachments(markdown, attachmentsDir) {
  // Match ![alt](url) and [text](url) where url looks like an S3/Notion asset
  const notionAsset = /https:\/\/(?:prod-files-secure\.s3|s3\.us-west-2\.amazonaws)\.amazonaws\.com[^\s")]+/g;
  const urls = [...new Set(markdown.match(notionAsset) ?? [])];

  let result = markdown;
  for (const url of urls) {
    const localPath = await downloadAttachment(url, attachmentsDir);
    result = result.replaceAll(url, localPath);
  }
  return result;
}

export function getAttachmentCount() {
  return attachmentCount;
}
