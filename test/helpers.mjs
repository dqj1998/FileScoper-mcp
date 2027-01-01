import { createHash } from "node:crypto";
import { mkdtemp, rm, stat, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/** Subset-complete copy of the FileScoper desktop schema (v5), for test fixtures only. */
const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS watched_roots (
  id INTEGER PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1,
  added_at INTEGER NOT NULL,
  last_scan_at INTEGER
);
CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY,
  stable_id TEXT NOT NULL UNIQUE,
  volume_id TEXT,
  os_file_id TEXT,
  path TEXT NOT NULL,
  name TEXT NOT NULL,
  ext TEXT NOT NULL,
  kind TEXT NOT NULL,
  size INTEGER NOT NULL,
  mtime_ns INTEGER NOT NULL,
  ctime_ns INTEGER,
  birthtime_ns INTEGER,
  quick_hash TEXT,
  content_hash TEXT,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  index_state TEXT NOT NULL,
  parser_version INTEGER,
  error_code TEXT,
  summary TEXT,
  tags_json TEXT,
  risk_level TEXT,
  risk_counts_json TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS files_path_active ON files(path) WHERE is_deleted = 0;
CREATE TABLE IF NOT EXISTS file_events (
  id INTEGER PRIMARY KEY,
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  old_path TEXT,
  new_path TEXT,
  detail_json TEXT,
  occurred_at INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS content_chunks (
  id INTEGER PRIMARY KEY,
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  chunk_ord INTEGER NOT NULL,
  anchor_kind TEXT NOT NULL,
  anchor_json TEXT NOT NULL,
  char_start INTEGER NOT NULL,
  char_end INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(file_id, chunk_ord)
);
-- files_fts (FTS5 virtual table) is intentionally omitted: Node 22.14's bundled SQLite does not
-- ship the fts5 module, and this bridge searches files/content_chunks with parameterized LIKE.
CREATE TABLE IF NOT EXISTS sensitive_hits (
  id INTEGER PRIMARY KEY,
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  chunk_id INTEGER,
  rule_id TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  start_offset INTEGER,
  end_offset INTEGER,
  masked_preview TEXT,
  confidence REAL NOT NULL DEFAULT 1.0,
  source TEXT NOT NULL DEFAULT 'rule',
  llm_reason TEXT,
  is_dismissed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS privacy_whitelist (
  id INTEGER PRIMARY KEY,
  scope TEXT NOT NULL,
  ref TEXT NOT NULL,
  rule_id TEXT,
  reason TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(scope, ref, rule_id)
);
CREATE TABLE IF NOT EXISTS translation_cache (
  id INTEGER PRIMARY KEY, source_hash TEXT NOT NULL, target_lang TEXT NOT NULL, source_lang TEXT,
  source_text TEXT NOT NULL, translated_text TEXT NOT NULL, model_id TEXT NOT NULL,
  prompt_version INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS chunk_embeddings (
  chunk_id INTEGER PRIMARY KEY REFERENCES content_chunks(id) ON DELETE CASCADE,
  file_id INTEGER NOT NULL, model_id TEXT NOT NULL, dim INTEGER NOT NULL, vector BLOB NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS model_registry (
  model_id TEXT PRIMARY KEY, kind TEXT NOT NULL, display_name TEXT NOT NULL, file_name TEXT NOT NULL,
  path TEXT, size_bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, status TEXT NOT NULL,
  error_code TEXT, prompt_version INTEGER, downloaded_at INTEGER, verified_at INTEGER
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, action TEXT NOT NULL, file_id INTEGER, detail_json TEXT, actor TEXT NOT NULL DEFAULT 'local'
);
CREATE TABLE IF NOT EXISTS daily_quota_usage (
  day_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (day_key, kind)
);
`;

function insertFile(db, f) {
  db.prepare(
    `INSERT INTO files (id, stable_id, path, name, ext, kind, size, mtime_ns, is_deleted, deleted_at,
      first_seen_at, last_seen_at, index_state, summary, tags_json, risk_level, risk_counts_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1700000000000000000, ?, ?, 1700000000000, 1700000000000, 'indexed', ?, ?, ?, ?, 1700000000000, 1700000000000)`,
  ).run(
    f.id,
    f.stable_id,
    f.path,
    f.name,
    f.ext,
    f.kind,
    f.size,
    f.is_deleted ?? 0,
    f.deleted_at ?? null,
    f.summary ?? null,
    f.tags_json ?? null,
    f.risk_level ?? null,
    f.risk_counts_json ?? null,
  );
}

function insertChunk(db, c) {
  db.prepare(
    `INSERT INTO content_chunks (id, file_id, chunk_ord, anchor_kind, anchor_json, char_start, char_end, text, created_at)
     VALUES (?, ?, 0, 'page', '{"page":1}', 0, ?, ?, 1700000000000)`,
  ).run(c.id, c.file_id, c.text.length, c.text);
}

function insertHit(db, h) {
  db.prepare(
    `INSERT INTO sensitive_hits (id, file_id, chunk_id, rule_id, category, severity, start_offset, end_offset,
      masked_preview, confidence, source, llm_reason, is_dismissed, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0.95, 'rule', ?, ?, 1700000000000)`,
  ).run(
    h.id,
    h.file_id,
    h.chunk_id ?? null,
    h.rule_id,
    h.category,
    h.severity,
    h.start_offset ?? null,
    h.end_offset ?? null,
    h.masked_preview ?? null,
    h.llm_reason ?? null,
    h.is_dismissed ?? 0,
  );
}

function insertEvent(db, e) {
  db.prepare(
    `INSERT INTO file_events (id, file_id, event_type, old_path, new_path, detail_json, occurred_at, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(e.id, e.file_id, e.event_type, e.old_path ?? null, e.new_path ?? null, e.detail_json ?? null, e.occurred_at, e.recorded_at ?? e.occurred_at);
}

/** Create a temporary fixture data directory + filescoper.db. No real user paths or data. */
export async function makeFixture() {
  const dir = await mkdtemp(join(tmpdir(), "filescoper-mcp-test-"));
  const dbPath = join(dir, "filescoper.db");
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);
  db.exec("INSERT INTO schema_meta(key, value) VALUES('schema_version', '5')");
  db.prepare("INSERT INTO watched_roots (id, path, enabled, added_at, last_scan_at) VALUES (?, ?, ?, ?, ?)").run(
    1,
    "/Users/test/Documents",
    1,
    1700000000000,
    1700000100000,
  );
  db.prepare("INSERT INTO watched_roots (id, path, enabled, added_at, last_scan_at) VALUES (?, ?, ?, ?, ?)").run(
    2,
    "/Users/test/Downloads",
    0,
    1700000001000,
    null,
  );

  insertFile(db, {
    id: 1,
    stable_id: "st-1",
    path: "/Users/test/Documents/Quarterly Report.pdf",
    name: "Quarterly Report.pdf",
    ext: "pdf",
    kind: "document",
    size: 120000,
    summary: "Quarterly budget and revenue review",
    tags_json: '["finance","report"]',
    risk_level: "green",
    risk_counts_json: '{"financial":2}',
  });
  insertChunk(db, {
    id: 1,
    file_id: 1,
    text: "Quarterly report: revenue plan, budget forecast and offline notes for the team.",
  });

  insertFile(db, {
    id: 2,
    stable_id: "st-2",
    path: "/Users/test/Documents/合同扫描件.pdf",
    name: "合同扫描件.pdf",
    ext: "pdf",
    kind: "document",
    size: 88000,
    summary: "客户合同扫描件",
    tags_json: '["合同"]',
    risk_level: "red",
    risk_counts_json: '{"identity":1,"contact":1}',
  });
  insertChunk(db, {
    id: 2,
    file_id: 2,
    text: "中文合同正文，包含保密标记 SECRET-ORIGINAL-TOKEN-XYZ 以及示例号码 110101199001011234。",
  });
  insertHit(db, {
    id: 1,
    file_id: 2,
    chunk_id: 2,
    rule_id: "cn_id_card",
    category: "identity",
    severity: "high",
    start_offset: 12,
    end_offset: 30,
    masked_preview: "1101**********1234",
    llm_reason: "LLM-REASON-SECRET-555",
  });
  insertHit(db, {
    id: 2,
    file_id: 2,
    chunk_id: 2,
    rule_id: "phone_cn",
    category: "contact",
    severity: "medium",
    start_offset: 60,
    end_offset: 71,
    masked_preview: "138****8000",
    is_dismissed: 1,
  });
  // Schema v5 migrates dismissed hits into privacy_whitelist (`scope='hit'`). A new
  // whitelisted hit on the otherwise-green file 1 must not hide its snippet or add to
  // privacy summary counts.
  insertHit(db, {
    id: 5,
    file_id: 1,
    chunk_id: 1,
    rule_id: "phone_cn",
    category: "contact",
    severity: "medium",
    start_offset: 5,
    end_offset: 16,
    masked_preview: "138****8000",
  });
  const insertWhitelist = db.prepare(
    "INSERT INTO privacy_whitelist (scope, ref, rule_id, reason, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  insertWhitelist.run("hit", "4", "email_addr", '{"source":"hit","category":"contact","preview":"t***@example.com"}', 1700000000000);
  insertWhitelist.run("file", "/Users/test/Documents/Quarterly Report.pdf", null, '{"source":"file"}', 1700000000000);

  insertFile(db, {
    id: 3,
    stable_id: "st-3",
    path: "/Users/test/Documents/Contacts.docx",
    name: "Contacts.docx",
    ext: "docx",
    kind: "document",
    size: 22000,
    summary: "Team contacts",
    tags_json: '["contacts"]',
    risk_level: "yellow",
    risk_counts_json: '{"contact":1}',
  });
  insertChunk(db, {
    id: 3,
    file_id: 3,
    text: "Contact list with phone number and email MASKED-PREVIEW-SECRET-777.",
  });
  insertHit(db, {
    id: 3,
    file_id: 3,
    chunk_id: 3,
    rule_id: "phone_cn",
    category: "contact",
    severity: "medium",
    start_offset: 20,
    end_offset: 31,
    masked_preview: "138****8000",
  });

  insertHit(db, {
    id: 4,
    file_id: 3,
    chunk_id: 3,
    rule_id: "email_addr",
    category: "contact",
    severity: "medium",
    start_offset: 32,
    end_offset: 48,
    masked_preview: "t***@example.com",
  });

  insertFile(db, {
    id: 4,
    stable_id: "st-4",
    path: "/Users/test/Documents/Project Plan.docx",
    name: "Project Plan.docx",
    ext: "docx",
    kind: "document",
    size: 24000,
    summary: "Offline file memory and local file search plan",
    tags_json: "{broken-json",
    risk_level: null,
    risk_counts_json: null,
  });
  insertChunk(db, {
    id: 4,
    file_id: 4,
    text: "Project plan for offline file memory and local file search. Export summary to PDF or DOCX when needed.",
  });

  insertFile(db, {
    id: 5,
    stable_id: "st-5",
    path: "/Users/test/Documents/Old Archived Report.pdf",
    name: "Old Archived Report.pdf",
    ext: "pdf",
    kind: "document",
    size: 55000,
    summary: "Archived old report",
    tags_json: '["archive"]',
    risk_level: "yellow",
    risk_counts_json: '{"financial":1}',
    is_deleted: 1,
    deleted_at: 1700000200000,
  });
  insertChunk(db, {
    id: 5,
    file_id: 5,
    text: "Archived old report with local search history and tombstone content.",
  });

  insertFile(db, {
    id: 6,
    stable_id: "st-6",
    path: "/Users/test/Downloads/Invoice 2026.pdf",
    name: "Invoice 2026.pdf",
    ext: "pdf",
    kind: "document",
    size: 14000,
    summary: "Invoice for local archive",
    tags_json: "[]",
    risk_level: "green",
    risk_counts_json: '{"financial":1}',
  });
  insertChunk(db, {
    id: 6,
    file_id: 6,
    text: "Invoice local PDF archive entry.",
  });

  insertEvent(db, {
    id: 1,
    file_id: 1,
    event_type: "created",
    new_path: "/Users/test/Documents/Quarterly Report.pdf",
    occurred_at: 1700000300000,
  });
  insertEvent(db, {
    id: 2,
    file_id: 1,
    event_type: "renamed",
    old_path: "/Users/test/Documents/Old Name.pdf",
    new_path: "/Users/test/Documents/Quarterly Report.pdf",
    detail_json: '{"reason":"rename","size":120000}',
    occurred_at: 1700000400000,
  });
  insertEvent(db, {
    id: 3,
    file_id: 1,
    event_type: "modified",
    detail_json:
      '{"masked_preview":"LEAK-EVENT-PREVIEW-123","text":"LEAK-EVENT-TEXT-456","reason":"content_changed"}',
    occurred_at: 1700000500000,
  });
  insertEvent(db, {
    id: 4,
    file_id: 5,
    event_type: "renamed",
    old_path: "/Users/test/Documents/Archive/Old.pdf",
    new_path: "/Users/test/Documents/Old Archived Report.pdf",
    detail_json: '{"reason":"move"}',
    occurred_at: 1600000000000,
  });
  insertEvent(db, {
    id: 5,
    file_id: 5,
    event_type: "deleted",
    detail_json: '{"reason":"watcher_delete","action":"delete","masked_preview":"LEAK-DELETED-999"}',
    occurred_at: 1700000200000,
  });

  db.close();

  const hashFile = async () => {
    const bytes = await readFile(dbPath);
    const info = await stat(dbPath);
    return {
      sha256: createHash("sha256").update(bytes).digest("hex"),
      mtimeMs: info.mtimeMs,
      size: info.size,
    };
  };

  return {
    dir,
    dbPath,
    env: { FILESCOPER_DATA_DIR: dir },
    hashFile,
    async cleanup() {
      await rm(dir, { recursive: true, force: true });
    },
  };
}

/** Temporary directory with no database (missing-app scenario). */
export async function makeEmptyDir() {
  const dir = await mkdtemp(join(tmpdir(), "filescoper-mcp-empty-"));
  return {
    dir,
    env: { FILESCOPER_DATA_DIR: dir },
    async cleanup() {
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export const SENSITIVE_MARKERS = [
  "SECRET-ORIGINAL-TOKEN-XYZ",
  "110101199001011234",
  "1101**********1234",
  "MASKED-PREVIEW-SECRET-777",
  "138****8000",
  "LLM-REASON-SECRET-555",
  "LEAK-EVENT-PREVIEW-123",
  "LEAK-EVENT-TEXT-456",
  "LEAK-DELETED-999",
];

export function resultText(result) {
  return result.content.map((part) => part.text ?? "").join("\n");
}

export function resultJson(result) {
  return JSON.parse(resultText(result));
}
