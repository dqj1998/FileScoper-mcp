/**
 * stdout is reserved for JSON-RPC: every diagnostic goes to stderr.
 * `FILESCOPER_MCP_DEBUG=1` raises verbosity without changing tool results.
 * Never log file contents, query strings, sensitive hits or full paths.
 */
const debugEnabled = process.env.FILESCOPER_MCP_DEBUG === "1";

export function warn(message: string): void {
  console.error(`[filescoper-mcp] ${message}`);
}

export function debug(message: string): void {
  if (debugEnabled) {
    console.error(`[filescoper-mcp] ${message}`);
  }
}
