# Notion → Obsidian Backup

One-command weekly backup of a Notion workspace to a local Obsidian-compatible Markdown vault.

Each run creates a new date-stamped folder (`BACKUP_ROOT/YYYY-MM-DD/`). No overwriting, no diffing.

## What this does

Notion is great for collaborative note-taking and project management, but it keeps your data locked in its own format with no native export automation. Obsidian is a local-first Markdown knowledge base — fast, offline, and fully searchable.

This tool bridges the two: it pulls every page and database your Notion integration can see, converts them to clean Markdown with YAML frontmatter, rewrites internal links to Obsidian `[[wikilinks]]`, downloads all attachments locally, and writes everything into a date-stamped folder you can open directly as an Obsidian vault.

```
Your Notion workspace
        │
        │  (Notion API — reads pages, databases, attachments)
        ▼
  notion-obsidian-backup
        │
        │  converts blocks → Markdown, rewrites links, downloads images
        ▼
BACKUP_ROOT/2026-06-14/     ← open this folder as an Obsidian vault
├── my-project.md
├── my-project/
│   └── meeting-notes.md
├── tasks/                  ← database rows become individual .md files
│   └── fix-login-bug.md
└── attachments/
    └── screenshot.png
```

Run it once manually, or schedule it automatically — every run produces a fresh snapshot without touching previous ones.

## Quick start

**What you configure → what gets synced:**

| You set in `.env` | What happens |
|---|---|
| `NOTION_TOKEN=secret_xxx` | Authenticates as your Notion integration — all pages shared with it are included |
| `BACKUP_ROOT=/path/to/Obsidian/NotionBackups` | Each run writes a new `YYYY-MM-DD/` folder here; open any of them as an Obsidian vault |
| `RETENTION_DAYS=90` *(optional)* | Backup folders older than 90 days are auto-deleted after each run |

**End result:** every page and database visible to your integration in Notion becomes a `.md` file in your Obsidian vault, with images saved locally and internal links working as `[[wikilinks]]`.

```bash
# 1. Copy and fill in your credentials
cp .env.example .env
# edit .env: set NOTION_TOKEN and BACKUP_ROOT

# 2. Install dependencies
npm install

# 3. Run a backup
npm run backup
# → creates BACKUP_ROOT/2026-06-14/ with all your Notion content

# 4. Open the dated folder as an Obsidian vault
# In Obsidian: Open folder as vault → select BACKUP_ROOT/2026-06-14/
```

To keep it running automatically every Wednesday and Sunday at 21:00, see [Automation](#automation-macos-launchd) below.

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
├── runs.log                # persistent run history (one JSON line per run)
└── 2026-06-15/
    ├── _log.txt            # per-run log: counts, errors, duration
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

## Run history

Every run appends one line to `BACKUP_ROOT/runs.log`:

```json
{"timestamp":"2026-06-14T21:00:00Z","runFolder":"2026-06-14","status":"ok","pagesOk":1354,"pagesFailed":0,"attachments":0,"durationMs":1820000}
```

`status` is `ok`, `partial` (some pages failed), or `fatal` (nothing exported). Failed pages are included with their slug, Notion ID, and error message.

Useful queries:

```bash
# summary of all runs
cat runs.log | jq '{date: .timestamp, status, pagesOk, pagesFailed}'

# show only failed/partial runs
cat runs.log | jq 'select(.status != "ok")'
```

## Automation (macOS launchd)

The plist is pre-configured with the correct paths. Load it once:

```bash
cp com.jessy.notion-backup.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.jessy.notion-backup.plist
```

Runs automatically every **Wednesday and Sunday at 21:00**. stdout/stderr go to `/tmp/notion-backup.stdout.log` and `/tmp/notion-backup.stderr.log`.

**If the Mac is asleep** at the scheduled time, launchd catches up and runs immediately on wake. **If it's shut down**, that run is skipped — the next scheduled run picks up.

To verify it's loaded:

```bash
launchctl list | grep notion-backup
```

To unload (e.g. to change the schedule):

```bash
launchctl unload ~/Library/LaunchAgents/com.jessy.notion-backup.plist
```

### Cron alternative

```cron
0 21 * * 3,0 cd /Users/usernow/Documents/dev/Notion-obsidian/notion-obsidian-backup && /opt/homebrew/bin/node src/index.js >> ~/notion-backup.log 2>&1
```

## Optional: retention

Set `RETENTION_DAYS=90` in `.env` to auto-delete backup folders older than 90 days after each run.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `NOTION_TOKEN is not set` | Check `.env` exists and has the token |
| Pages missing from backup | Share them with your integration in Notion (Connections) |
| Images not rendering in Obsidian | Confirm `attachments/` folder is inside the vault folder |
| Rate limit errors | Script retries automatically (3× with 5s/15s/30s backoff); back-to-back manual runs can exhaust the limit — wait a few minutes |
| Missed run (Mac was off) | Run `npm run backup` manually, or wait for the next scheduled run |
