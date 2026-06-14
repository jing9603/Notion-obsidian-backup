# Notion → Obsidian Backup

One-command weekly backup of a Notion workspace to a local Obsidian-compatible Markdown vault.

Each run creates a new date-stamped folder (`BACKUP_ROOT/YYYY-MM-DD/`). No overwriting, no diffing.

## Setup

### 1. Notion integration

1. Go to https://notion.so/profile/integrations and create an **Internal Integration**.
2. Copy the secret token.
3. In Notion, open each top-level page or database → right sidebar → **Connections** → add your integration. Sharing a parent cascades to all children.

### 2. Configure

```bash
cp .env.example .env
```

Edit `.env`:

```
NOTION_TOKEN=secret_xxx...
BACKUP_ROOT=/Users/jessy/Obsidian/NotionBackups
# RETENTION_DAYS=90
```

### 3. Install and run

```bash
npm install
npm run backup
```

The first run dumps everything to `BACKUP_ROOT/YYYY-MM-DD/`. Open that folder as an Obsidian vault.

## Output structure

```
BACKUP_ROOT/
└── 2026-06-15/
    ├── _log.txt            # counts, errors, duration
    ├── attachments/        # downloaded images and files
    └── <page-slug>.md      # top-level pages
        <page-slug>/        # child pages live in a sibling folder
            <child-slug>.md
        <database-slug>/    # database rows as individual .md files
            <row-slug>.md
```

Each file has YAML frontmatter:

```yaml
---
title: "Q4 Planning"
notion_id: "abc123-..."
created: "2026-01-15T10:00:00Z"
edited: "2026-06-10T14:32:00Z"
source: "https://notion.so/abc123..."
tags: ["planning", "q4"]
---
```

Internal Notion links are rewritten to Obsidian `[[wikilinks]]`. Images are downloaded locally.

## Weekly automation (macOS launchd)

1. Edit `com.jessy.notion-backup.plist`:
   - Update `WorkingDirectory` to the absolute path of this repo.
   - Update the `node` path (`which node` in your terminal).

2. Copy to LaunchAgents and load:

```bash
cp com.jessy.notion-backup.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.jessy.notion-backup.plist
```

Runs every Sunday at 09:00. Logs go to `/tmp/notion-backup.stdout.log`.

To unload: `launchctl unload ~/Library/LaunchAgents/com.jessy.notion-backup.plist`

### Cron alternative

```cron
0 9 * * 0 cd /path/to/notion-obsidian-backup && /usr/local/bin/node src/index.js >> ~/notion-backup.log 2>&1
```

## Optional: retention

Set `RETENTION_DAYS=90` in `.env` to auto-delete backup folders older than 90 days after each run.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `NOTION_TOKEN is not set` | Check `.env` exists and has the token |
| Pages missing from backup | Share them with your integration in Notion (Connections) |
| Images not rendering in Obsidian | Confirm `attachments/` folder is inside the vault folder |
| Rate limit errors | The script retries automatically (3× with backoff) |
