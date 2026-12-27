import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { ROOT, makeEmptyDir, makeFixture, resultJson, resultText } from "./helpers.mjs";

async function withClient(env, fn) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(ROOT, "dist/index.js")],
    env: { ...process.env, ...env },
    stderr: "pipe",
  });
  const client = new Client({ name: "filescoper-test", version: "0.0.0" });
  try {
    await client.connect(transport);
    await fn(client);
  } finally {
    await client.close().catch(() => undefined);
  }
}

test("stdio MCP server lists 4 tools with untrusted warnings and completes real calls", async () => {
  const fixture = await makeFixture();
  try {
    await withClient(fixture.env, async (client) => {
      const instructions = client.getInstructions() ?? "";
      assert.match(instructions, /untrusted/i);
      assert.match(instructions, /read-only/i);
      assert.match(instructions, /search_files/);

      const listed = await client.listTools();
      const names = listed.tools.map((tool) => tool.name).sort();
      assert.deepEqual(names, ["get_file_detail", "get_file_timeline", "get_privacy_summary", "search_files"]);
      for (const tool of listed.tools) {
        assert.match(tool.description ?? "", /untrusted/i, `${tool.name} description warns about untrusted data`);
        assert.equal(tool.annotations?.readOnlyHint, true, `${tool.name} is annotated read-only`);
      }

      const search = await client.callTool(
        { name: "search_files", arguments: { query: "Quarterly", limit: 5 } },
        undefined,
        { timeout: 10_000 },
      );
      assert.equal(search.isError, false);
      const searchData = resultJson(search);
      assert.equal(searchData.results[0].name, "Quarterly Report.pdf");
      assert.match(searchData.notice, /untrusted/i);

      const privacy = await client.callTool(
        { name: "get_privacy_summary", arguments: { root: "/Users/test/Documents" } },
        undefined,
        { timeout: 10_000 },
      );
      assert.equal(privacy.isError, false);
      assert.equal(resultJson(privacy).active_files, 4);

      const detail = await client.callTool(
        { name: "get_file_detail", arguments: { file_id: 3 } },
        undefined,
        { timeout: 10_000 },
      );
      assert.equal(detail.isError, false);
      assert.ok(!resultText(detail).includes("138****8000"));

      const bad = await client.callTool(
        { name: "get_file_detail", arguments: { file_id: 99999 } },
        undefined,
        { timeout: 10_000 },
      );
      assert.equal(bad.isError, true);
    });
  } finally {
    await fixture.cleanup();
  }
});

test("stdio MCP server returns install guidance without crashing when the database is missing", async () => {
  const empty = await makeEmptyDir();
  try {
    await withClient(empty.env, async (client) => {
      const listed = await client.listTools();
      assert.equal(listed.tools.length, 4);
      for (const [name, args] of [
        ["search_files", { query: "report" }],
        ["get_file_detail", { file_id: 1 }],
        ["get_file_timeline", { file_id: 1 }],
        ["get_privacy_summary", {}],
      ]) {
        const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 10_000 });
        assert.equal(result.isError, false, `${name} returns guidance, not an error`);
        assert.match(resultText(result), /https:\/\/filescoper\.com\/en\/download\.html/);
      }
    });
  } finally {
    await empty.cleanup();
  }
});
