import assert from "node:assert/strict";
import test from "node:test";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";

import { resolveDataDirs } from "../dist/db.js";

import { ROOT } from "./helpers.mjs";

const HARD_KEYWORDS = [
  "local file search",
  "offline",
  "file memory",
  "privacy",
  "sensitive data",
  "no cloud upload",
  "PDF",
  "DOCX",
];

test("package metadata matches the v0.1.1 contract", async () => {
  const pkg = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "@filescoper/mcp");
  assert.equal(pkg.version, "0.1.1");
  assert.equal(pkg.type, "module");
  assert.equal(pkg.license, "Apache-2.0");
  assert.deepEqual(pkg.bin, { "filescoper-mcp": "dist/index.js" });
  assert.equal(pkg.engines.node, ">=22");
  assert.equal(pkg.mcpName, "io.github.dqj1998/filescoper-mcp");
  assert.match(pkg.repository.url, /github\.com\/dqj1998\/FileScoper-mcp/);
  assert.equal(pkg.homepage, "https://filescoper.com/");
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ["@modelcontextprotocol/sdk", "zod"]);
  await access(join(ROOT, "package-lock.json"));
  assert.equal(pkg.scripts.publish, undefined, "no publish script may exist");
});

test("server.json and glama.json follow the registry shapes", async () => {
  const server = JSON.parse(await readFile(join(ROOT, "server.json"), "utf8"));
  assert.equal(server.name, "io.github.dqj1998/filescoper-mcp");
  assert.equal(server.title, "FileScoper");
  assert.equal(server.version, "0.1.1");
  assert.equal(server.repository.url, "https://github.com/dqj1998/FileScoper-mcp");
  assert.equal(server.repository.source, "github");
  assert.equal(server.packages[0].registryType, "npm");
  assert.equal(server.packages[0].identifier, "@filescoper/mcp");
  assert.equal(server.packages[0].version, "0.1.1");
  assert.equal(server.packages[0].transport.type, "stdio");
  const glama = JSON.parse(await readFile(join(ROOT, "glama.json"), "utf8"));
  assert.deepEqual(glama.maintainers, ["dqj1998"]);
});

test("README and docs/promotion.md cover all 8 hard keywords", async () => {
  for (const file of ["README.md", "docs/promotion.md"]) {
    const text = await readFile(join(ROOT, file), "utf8");
    for (const keyword of HARD_KEYWORDS) {
      assert.ok(text.includes(keyword), `${file} is missing hard keyword: ${keyword}`);
    }
  }
});

test("README first screen, privacy / pricing wording and client configs", async () => {
  const readme = await readFile(join(ROOT, "README.md"), "utf8");
  for (const heading of ["Claude Desktop", "Cursor", "OpenCode", "Cline"]) {
    assert.ok(readme.includes(heading), `README missing ${heading} config`);
  }
  assert.ok(readme.includes("npx -y @filescoper/mcp"));
  assert.ok(readme.includes("https://filescoper.com/en/download.html"));
  assert.ok(readme.includes("$79"));
  assert.ok(readme.includes("$39"));
  assert.ok(readme.includes("mainland China"));
  assert.ok(readme.includes("FILESCOPER_DATA_DIR"));
  assert.ok(!readme.includes("100%"), "no absolute 100% claims");
  assert.ok(!/\b100 percent\b/i.test(readme));
  assert.match(readme, /untrusted/i);
  assert.match(readme, /read-only/i);
  assert.ok(!readme.includes("npm badge"), "no badge placeholders");
});

test("macOS data directory discovery includes the Mac App Store container fallback", () => {
  const dirs = resolveDataDirs({ HOME: "/Users/me" });
  assert.deepEqual(dirs, [
    "/Users/me/Library/Application Support/com.filescoper.app",
    "/Users/me/Library/Containers/com.filescoper.app.mas/Data/Library/Application Support/com.filescoper.app.mas",
  ]);
});

test("required docs and examples exist with release status", async () => {
  for (const file of ["SECURITY.md", "CHANGELOG.md", "docs/promotion.md", "examples/01-local-file-search.md"]) {
    await access(join(ROOT, file));
  }
  const promotion = await readFile(join(ROOT, "docs/promotion.md"), "utf8");
  assert.match(promotion, /v0\.1\.1/);
  assert.match(promotion, /FileScoper 1\.0\.0/);
  const examples = await readFile(join(ROOT, "examples/01-local-file-search.md"), "utf8");
  assert.match(examples, /search_files/);
  const privacyExample = await readFile(join(ROOT, "examples/02-privacy-review.md"), "utf8");
  assert.match(privacyExample, /get_privacy_summary/);
});
