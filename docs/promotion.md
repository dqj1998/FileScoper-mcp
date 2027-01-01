# Listing and promotion copy (draft)

Status (2027-01-01): **v0.1.1** — compatibility update for FileScoper 1.0.0. Publication and
directory submission status is recorded in README.md and CHANGELOG.md; never claim a listing or
registry entry that has not actually been created.

## Listing status

- **npm (`@filescoper/mcp`)**: v0.1.1 publish attempted 2027-01-01 and blocked by npm auth (PUT 404); not yet on registry. GitHub release `v0.1.1` is live.
- **Official MCP Registry (`io.github.dqj1998/filescoper-mcp`)**: `server.json` updated to 0.1.1.
- **Glama**: `glama.json` prepared; listing status see marketing ledger.
- **PulseMCP / mcp.directory / awesome-mcp-servers**: submit only after the npm package is reachable.
- **Website `/mcp` page / llms.txt**: updated through the FileScoper marketing events.

## Canonical keywords

Use exactly these in directory descriptions and the README first screen:

- `local file search`
- `offline`
- `file memory`
- `privacy`
- `sensitive data`
- `no cloud upload`
- `PDF`
- `DOCX`

## Short description / meta description (≤ 160 chars)

> Local, read-only MCP bridge for FileScoper: offline local file search, file memory and privacy counts for sensitive data — no cloud upload.

## Tagline (≤ 160 chars)

> Search local files and file memory from your AI agent — offline, read-only, no cloud upload.

## Long description

> FileScoper MCP is a local, read-only bridge to the FileScoper desktop app's on-device index.
> Ask your agent to find PDF, DOCX and other indexed files by name, path, summary or content with
> `search_files`; inspect metadata, tags, risk light and counts with `get_file_detail`; follow
> renames and deletions with `get_file_timeline`; and review risk totals with
> `get_privacy_summary`. Everything runs offline on your machine with no cloud upload, no account
> and no telemetry: the server opens `filescoper.db` read-only through Node's built-in SQLite and
> never returns sensitive-data originals, masked previews, offsets or anchors. The desktop app is
> required (it builds the index). Output is a conservative read-only subset: red/yellow files hide
> snippets and only counts are returned for sensitive data — MCP v0.1 still hides sensitive
> originals, masked previews, offsets, anchors and locations even though the desktop app's Free v2
> plan shows hit locations/masked previews/reveal. Desktop Free v2 includes up to 2 watched
> folders, unlimited indexed files (no 1,000-file cap), 30-day history, risk lights/counts,
> single-sentence translation (unlimited), 2 full-text/batch translation documents per day and
> 2 redacted copy exports per day. Pro Lifetime ($79 one-time) removes folder/history/quota limits
> and adds audit log export; Pro Annual $39 is reserved and not on sale. Free and paid editions are offered only
> outside mainland China (overseas, Hong Kong, Macao and Taiwan); mainland China does not sell the
> paid edition and has no RMB price. Prices follow the live official website. FileScoper is local
> and offline, keeps originals read-only, exports redacted copies only, and avoids absolute claims.
> v0.1.x exposes 4 read-only tools and does not include export, reveal, write or Pro-only features.

## Directory blurbs (draft, do not submit yet)

| Site | Field | Copy |
|---|---|---|
| Glama | meta description | Local, read-only MCP bridge for FileScoper: offline local file search, file memory and privacy counts for sensitive data — no cloud upload. |
| Glama | tagline | Search local files and file memory from your AI agent — offline, read-only, no cloud upload. |
| Glama | category | Productivity / File Search / Privacy |
| PulseMCP | one-liner | Local file search and file memory over your FileScoper index — offline, read-only, privacy counts for sensitive data, no cloud upload. |
| mcp.directory | short description | Read-only MCP bridge for FileScoper: local file search, file memory, privacy summary. |
| Official MCP Registry | description (from server.json) | Local read-only MCP bridge for FileScoper: search your on-device file index and inspect file memory and privacy counts. |
| awesome-mcp-servers | blurb | FileScoper MCP — read-only local file search, file memory and privacy counts (PDF, DOCX; offline, no cloud upload). |

## Submission checklist (all unchecked; requires approval)

- [ ] npm publish `@filescoper/mcp@0.1.1`
- [ ] Official MCP Registry `io.github.dqj1998/filescoper-mcp`
- [ ] Glama listing
- [ ] PulseMCP / mcp.directory / awesome-mcp-servers
- [ ] Website `/mcp` page and `llms.txt`
