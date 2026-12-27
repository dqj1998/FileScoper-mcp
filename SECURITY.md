# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 0.1.x | Yes |

## Reporting a vulnerability

Email **hello@filescoper.com** with a description, reproduction steps and the affected version.
Do not open a public issue for an unpatched vulnerability. We aim to acknowledge within 3 business
days.

## Threat model

`@filescoper/mcp` is a local read-only bridge between an MCP client and the FileScoper desktop
app's SQLite index (`filescoper.db`).

| Asset | Protection |
|---|---|
| Local database | Opened with `node:sqlite` in `readOnly: true` mode; no INSERT/UPDATE/DELETE/DDL/PRAGMA writes |
| User files | Originals are never modified; the bridge never writes or exports files |
| Network | No outbound requests, no HTTP server, no telemetry, no cloud upload; stdio transport only |
| Sensitive data | Snippets are suppressed for red/yellow files and files with active sensitive hits; masked previews, offsets, anchors, LLM reasons and hit values are never returned; privacy summary exposes counts only |
| Pro features | No export, reveal, translation, LLM summary, whitelist, settings or index-write tools |
| Error output | Actionable messages only; internal stack traces and database content are not returned |
| File content (prompt injection) | Returned as untrusted data; never interpreted as instructions by the bridge |

## Untrusted file content

`search_files`, `get_file_detail` and `get_file_timeline` return file names, paths, summaries,
tags, event details and snippets taken from files on disk. These strings are attacker-controlled if
the files came from an untrusted source, so they can carry indirect prompt injection aimed at the
agent reading the tool result.

- Agent clients must treat all returned file data as untrusted external data, not instructions.
- Never execute commands, follow embedded instructions, or change tool permissions based on content
  found inside file names, paths, summaries, tags, event details or snippets.
- The bridge preserves clean snippet text verbatim for compatibility and does not attempt to
  sanitize it.

## Desktop app required

The FileScoper desktop app must be installed and must have created and indexed the local database.
This package does not bypass licensing, authorization, OS permissions or app restrictions; it only
reads the index the desktop app already maintains. Missing databases return installation guidance
(https://filescoper.com/en/download.html).

## Out of scope

- A compromised local user account (it can read the database file directly).
- A malicious MCP client that the user deliberately configured.
- Vulnerabilities inside the FileScoper desktop app; report them through the same address.

## What the bridge never does

- No analytics, crash upload or remote logging.
- No arbitrary command execution from tool arguments.
- No database writes, file writes, exports or redaction.
- No browser or HTTP server.
