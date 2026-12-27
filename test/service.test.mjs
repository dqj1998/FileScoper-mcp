import assert from "node:assert/strict";
import test from "node:test";

import {
  getFileDetail,
  getFileTimeline,
  getPrivacySummary,
  searchFiles,
} from "../dist/service.js";
import { makeEmptyDir, makeFixture, resultJson, resultText, SENSITIVE_MARKERS } from "./helpers.mjs";

test("search_files finds English and CJK names/content with clean snippets, filters and tombstones", async () => {
  const fixture = await makeFixture();
  try {
    const english = searchFiles({ query: "Quarterly" }, fixture.env);
    assert.equal(english.isError, false);
    const data = resultJson(english);
    assert.equal(data.results.length, 1);
    assert.equal(data.results[0].name, "Quarterly Report.pdf");
    assert.equal(data.results[0].file_id, 1);
    assert.match(data.results[0].snippet, /Quarterly report/);
    assert.match(data.results[0].snippet, /offline notes/);
    assert.ok(data.results[0].snippet.length <= 210);
    assert.deepEqual(data.results[0].risk_counts, { financial: 2 });
    assert.equal(data.results[0].risk_level, "green");
    assert.match(data.notice, /untrusted/i);

    const cjk = resultJson(searchFiles({ query: "中文合同" }, fixture.env));
    assert.equal(cjk.results.length, 1);
    assert.equal(cjk.results[0].file_id, 2);
    assert.equal(cjk.results[0].risk_level, "red");
    assert.equal(cjk.results[0].snippet, null);
    assert.equal(cjk.results[0].snippet_hidden, true);

    // Content matched through content_chunks for a document whose file name does not contain the query.
    const body = resultJson(searchFiles({ query: "local file search" }, fixture.env));
    assert.equal(body.results[0].file_id, 4);
    assert.match(body.results[0].snippet, /local file search/);

    // Deleted tombstones are excluded by default and included on request.
    const activeOnly = resultJson(searchFiles({ query: "Archived" }, fixture.env));
    assert.equal(activeOnly.results.length, 0);
    const withDeleted = resultJson(searchFiles({ query: "Archived", include_deleted: true }, fixture.env));
    assert.equal(withDeleted.results.length, 1);
    assert.equal(withDeleted.results[0].file_id, 5);
    assert.equal(withDeleted.results[0].is_deleted, true);
    assert.equal(withDeleted.results[0].deleted_at, 1700000200000);
    assert.equal(withDeleted.results[0].snippet, null, "yellow tombstone must hide snippet");

    // risk_level and limit filters; active results sort before tombstones.
    const yellowDeleted = resultJson(
      searchFiles({ query: "report", include_deleted: true, risk_level: "yellow" }, fixture.env),
    );
    assert.deepEqual(yellowDeleted.results.map((r) => r.file_id), [5]);
    const limited = resultJson(searchFiles({ query: "report", include_deleted: true, limit: 1 }, fixture.env));
    assert.equal(limited.results.length, 1);
    assert.equal(limited.results[0].file_id, 1);
    const unknownRisk = resultJson(searchFiles({ query: "file", risk_level: "unknown" }, fixture.env));
    assert.deepEqual(unknownRisk.results.map((r) => r.file_id), [4]);
    const greenLocal = resultJson(searchFiles({ query: "local", risk_level: "green" }, fixture.env));
    assert.deepEqual(greenLocal.results.map((r) => r.file_id), [6]);

    // Parameterized queries: injection-looking input is just a literal with zero hits.
    const injection = searchFiles({ query: "' OR 1=1 --" }, fixture.env);
    assert.equal(injection.isError, false);
    assert.equal(resultJson(injection).results.length, 0);

    // Validation errors are actionable.
    assert.equal(searchFiles({ query: "   " }, fixture.env).isError, true);
    assert.match(resultText(searchFiles({ query: "x", limit: 99 }, fixture.env)), /limit/);
  } finally {
    await fixture.cleanup();
  }
});

test("search_files and detail never leak sensitive originals, masked previews, offsets, anchors or LLM reasons", async () => {
  const fixture = await makeFixture();
  try {
    const outputs = [
      searchFiles({ query: "SECRET-ORIGINAL-TOKEN-XYZ" }, fixture.env),
      searchFiles({ query: "合同" }, fixture.env),
      searchFiles({ query: "MASKED-PREVIEW-SECRET" }, fixture.env),
      searchFiles({ query: "contacts" }, fixture.env),
      getFileDetail({ file_id: 2 }, fixture.env),
      getFileDetail({ path: "/Users/test/Documents/Contacts.docx" }, fixture.env),
      getFileTimeline({ file_id: 1 }, fixture.env),
      getFileTimeline({ file_id: 2 }, fixture.env),
      getFileTimeline({ file_id: 5 }, fixture.env),
      getPrivacySummary({}, fixture.env),
    ];
    const combined = outputs.map(resultText).join("\n");
    for (const marker of SENSITIVE_MARKERS) {
      assert.ok(!combined.includes(marker), `sensitive marker leaked: ${marker}`);
    }
    for (const field of [
      "masked_preview",
      "start_offset",
      "end_offset",
      "anchor_json",
      "anchor_kind",
      "char_start",
      "char_end",
      "llm_reason",
      "sensitive_hits",
      "confidence",
    ]) {
      assert.ok(!combined.includes(`"${field}"`), `sensitive field leaked: ${field}`);
    }
    // Hidden snippets return a placeholder, never original content.
    const red = resultJson(searchFiles({ query: "合同" }, fixture.env));
    assert.equal(red.results[0].snippet, null);
    assert.match(red.results[0].snippet_placeholder, /sensitive content hidden/);
  } finally {
    await fixture.cleanup();
  }
});

test("get_file_detail returns Free-equivalent metadata, tags and watched root", async () => {
  const fixture = await makeFixture();
  try {
    const byId = resultJson(getFileDetail({ file_id: 1 }, fixture.env));
    assert.equal(byId.file.file_id, 1);
    assert.equal(byId.file.stable_id, "st-1");
    assert.equal(byId.file.path, "/Users/test/Documents/Quarterly Report.pdf");
    assert.equal(byId.file.name, "Quarterly Report.pdf");
    assert.equal(byId.file.kind, "document");
    assert.equal(byId.file.ext, "pdf");
    assert.equal(byId.file.size, 120000);
    assert.equal(byId.file.is_deleted, false);
    assert.equal(byId.file.summary, "Quarterly budget and revenue review");
    assert.deepEqual(byId.file.tags, ["finance", "report"]);
    assert.equal(byId.file.risk_level, "green");
    assert.deepEqual(byId.file.risk_counts, { financial: 2 });
    assert.equal(byId.file.watched_root, "/Users/test/Documents");
    assert.match(byId.notice, /untrusted/i);

    const byPath = resultJson(getFileDetail({ path: "/Users/test/Documents/Project Plan.docx" }, fixture.env));
    assert.equal(byPath.file.file_id, 4);
    assert.equal(byPath.file.risk_level, "unknown");
    assert.deepEqual(byPath.file.tags, [], "malformed tags_json falls back to empty array");

    const red = resultJson(getFileDetail({ file_id: 2 }, fixture.env));
    assert.equal(red.file.risk_level, "red");
    assert.deepEqual(red.file.risk_counts, { identity: 1, contact: 1 });
    assert.deepEqual(red.file.tags, ["合同"]);
    assert.ok(!("sensitive_hits" in red.file));

    assert.equal(getFileDetail({}, fixture.env).isError, true);
    assert.equal(getFileDetail({ file_id: 1, path: "/x" }, fixture.env).isError, true);
    const missingId = getFileDetail({ file_id: 9999 }, fixture.env);
    assert.equal(missingId.isError, true);
    assert.match(resultText(missingId), /search_files/);
    const badId = getFileDetail({ file_id: -3 }, fixture.env);
    assert.equal(badId.isError, true);
    assert.match(resultText(badId), /positive integer/);
    const missingPath = getFileDetail({ path: "/Users/test/Documents/Not There.pdf" }, fixture.env);
    assert.equal(missingPath.isError, true);
    assert.match(resultText(missingPath), /index/);
  } finally {
    await fixture.cleanup();
  }
});

test("get_file_timeline returns descending events, tombstone history and sanitized details", async () => {
  const fixture = await makeFixture();
  try {
    const timeline = resultJson(getFileTimeline({ file_id: 1 }, fixture.env));
    assert.equal(timeline.file.file_id, 1);
    assert.equal(timeline.file.path, "/Users/test/Documents/Quarterly Report.pdf");
    assert.equal(timeline.events.length, 3);
    assert.deepEqual(
      timeline.events.map((e) => e.event_type),
      ["modified", "renamed", "created"],
    );
    const modified = timeline.events[0];
    assert.deepEqual(modified.detail, { reason: "content_changed" });
    assert.equal(timeline.events[1].old_path, "/Users/test/Documents/Old Name.pdf");
    assert.equal(timeline.events[1].new_path, "/Users/test/Documents/Quarterly Report.pdf");
    assert.deepEqual(timeline.events[1].detail, { reason: "rename", size: 120000 });

    const tomb = resultJson(getFileTimeline({ path: "/Users/test/Documents/Old Archived Report.pdf" }, fixture.env));
    assert.equal(tomb.file.is_deleted, true);
    assert.equal(tomb.file.deleted_at, 1700000200000);
    assert.deepEqual(
      tomb.events.map((e) => e.event_type),
      ["deleted", "renamed"],
    );
    assert.deepEqual(tomb.events[0].detail, { reason: "watcher_delete", action: "delete" });
    assert.deepEqual(tomb.events[1].detail, { reason: "move" });

    assert.equal(getFileTimeline({ file_id: 404 }, fixture.env).isError, true);
    assert.equal(getFileTimeline({}, fixture.env).isError, true);
  } finally {
    await fixture.cleanup();
  }
});

test("get_privacy_summary aggregates counts only and supports root filtering", async () => {
  const fixture = await makeFixture();
  try {
    const all = resultJson(getPrivacySummary({}, fixture.env));
    assert.equal(all.watched_roots.length, 2);
    assert.deepEqual(all.watched_roots[0], {
      path: "/Users/test/Documents",
      enabled: true,
      added_at: 1700000000000,
      last_scan_at: 1700000100000,
    });
    assert.equal(all.watched_roots[1].enabled, false);
    assert.equal(all.watched_roots[1].last_scan_at, null);
    assert.equal(all.active_files, 5);
    assert.equal(all.deleted_files, 1);
    assert.deepEqual(all.risk_levels, { red: 1, yellow: 2, green: 2, unknown: 1 });
    assert.equal(all.total_sensitive_hits, 2, "dismissed hits are excluded");
    assert.deepEqual(all.hits_by_category, { contact: 1, identity: 1 });
    assert.deepEqual(all.hits_by_rule, { cn_id_card: 1, phone_cn: 1 });

    const docs = resultJson(getPrivacySummary({ root: "/Users/test/Documents" }, fixture.env));
    assert.equal(docs.watched_roots.length, 1);
    assert.equal(docs.active_files, 4);
    assert.equal(docs.deleted_files, 1);
    assert.deepEqual(docs.risk_levels, { red: 1, yellow: 2, green: 1, unknown: 1 });
    assert.equal(docs.total_sensitive_hits, 2);

    const downloads = resultJson(getPrivacySummary({ root: "/Users/test/Downloads" }, fixture.env));
    assert.equal(downloads.watched_roots.length, 1);
    assert.equal(downloads.watched_roots[0].enabled, false);
    assert.equal(downloads.active_files, 1);
    assert.equal(downloads.deleted_files, 0);
    assert.deepEqual(downloads.risk_levels, { red: 0, yellow: 0, green: 1, unknown: 0 });
    assert.equal(downloads.total_sensitive_hits, 0);

    // Substring root filter matches both watched roots.
    const partial = resultJson(getPrivacySummary({ root: "test" }, fixture.env));
    assert.equal(partial.watched_roots.length, 2);
    assert.equal(partial.active_files, 5);
  } finally {
    await fixture.cleanup();
  }
});

test("missing database returns actionable install guidance with isError:false for all 4 tools", async () => {
  const empty = await makeEmptyDir();
  try {
    const results = [
      searchFiles({ query: "report" }, empty.env),
      getFileDetail({ file_id: 1 }, empty.env),
      getFileTimeline({ file_id: 1 }, empty.env),
      getPrivacySummary({}, empty.env),
    ];
    for (const result of results) {
      assert.equal(result.isError, false);
      const text = resultText(result);
      assert.match(text, /https:\/\/filescoper\.com\/en\/download\.html/);
      assert.match(text, /desktop app is required/i);
      assert.match(text, /index/i);
      assert.match(text, /FILESCOPER_DATA_DIR/);
    }
  } finally {
    await empty.cleanup();
  }
});

test("corrupted database returns non-crash actionable error without leaking stack", async () => {
  const empty = await makeEmptyDir();
  try {
    const { writeFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    await writeFile(join(empty.dir, "filescoper.db"), "this is not a sqlite database at all");
    const result = searchFiles({ query: "x" }, empty.env);
    assert.equal(result.isError, true);
    const text = resultText(result);
    assert.match(text, /could not be read|repaired|repair/i);
    assert.ok(!text.includes("this is not a sqlite"));
    assert.ok(!/\bat\s+\w+\s*\(/.test(text), "no stack frames");
  } finally {
    await empty.cleanup();
  }
});
