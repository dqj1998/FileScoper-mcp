# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.1] - 2027-01-01

### Changed

- Compatibility update for FileScoper 1.0.0 (desktop database schema v5):
  - `search_files` and `get_privacy_summary` now honor `privacy_whitelist` entries
    (`hit`, `file`, `dir`, `rule` scopes), legacy `is_dismissed`, and high-confidence LLM
    overrides when deciding whether a file has active sensitive hits and when counting hits.
  - macOS database discovery now falls back to the Mac App Store sandbox container path
    (`~/Library/Containers/com.filescoper.app.mas/Data/Library/Application Support/com.filescoper.app.mas/filescoper.db`).
- Test fixture updated from schema v2 to schema v5 (including `daily_quota_usage` and
  whitelist regression cases).

### Release status

- GitHub release `v0.1.1` published (2027-01-01).
- npm publish attempted 2027-01-01: blocked (registry `PUT` returned 404 / local npm auth invalid); retry after npm owner login or Trusted Publishing setup.

## [0.1.0] - 2026-12-27

### Added

- Read-only stdio MCP server (`@filescoper/mcp`, bin `filescoper-mcp`) for Node 22+ using
  `@modelcontextprotocol/sdk`, `zod` and built-in `node:sqlite`.
- Four read-only tools: `search_files`, `get_file_detail`, `get_file_timeline`,
  `get_privacy_summary`.
- Local database discovery: `FILESCOPER_DATA_DIR` override, macOS
  `~/Library/Application Support/com.filescoper.app/filescoper.db`, Windows
  `%LOCALAPPDATA%\FileScoper\data\filescoper.db`, other platforms
  `~/.local/share/filescoper/filescoper.db`.
- Missing database returns actionable install guidance with `isError: false`
  (https://filescoper.com/en/download.html); locked/corrupt databases return non-crash errors.
- Free-equivalent privacy rules: hidden snippets for red/yellow files or active sensitive hits,
  no masked previews/offsets/anchors/LLM reasons, counts-only privacy summary, sanitized timeline
  details.
- Untrusted-data warnings in server instructions and every tool description.
- Tests: temporary schema fixture, English/CJK search, tombstones, filters, sensitive-data
  assertions, detail/timeline/privacy counts, missing/corrupt database, read-only hash check,
  static source checks, stdio MCP protocol smoke tests, documentation checks.
- Docs: README, `docs/promotion.md` (draft, unpublished), `SECURITY.md`, `server.json`,
  `glama.json`, examples.
