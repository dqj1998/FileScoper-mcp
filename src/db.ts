/**
 * Data directory discovery and read-only SQLite access for the local FileScoper index.
 * The database is created and maintained by the FileScoper desktop app; this package
 * only ever opens it with `readOnly: true`.
 */
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { DOWNLOAD_URL } from "./links.js";

export const DB_FILE_NAME = "filescoper.db";

export type Env = Record<string, string | undefined>;

/**
 * Resolve FileScoper data directory candidates in priority order:
 * 1. `FILESCOPER_DATA_DIR` (explicit override, tests and advanced setups);
 * 2. macOS: `~/Library/Application Support/com.filescoper.app`, then the Mac App Store
 *    sandbox container `~/Library/Containers/com.filescoper.app.mas/Data/Library/Application Support/com.filescoper.app.mas`;
 * 3. Windows: `%LOCALAPPDATA%\FileScoper\data`;
 * 4. other platforms: `~/.local/share/filescoper` (best-effort).
 */
export function resolveDataDirs(env: Env = process.env): string[] {
  const override = env.FILESCOPER_DATA_DIR?.trim();
  if (override) return [override];
  const home = env.HOME?.trim() || env.USERPROFILE?.trim() || homedir();
  if (process.platform === "darwin") {
    return [
      join(home, "Library", "Application Support", "com.filescoper.app"),
      join(
        home,
        "Library",
        "Containers",
        "com.filescoper.app.mas",
        "Data",
        "Library",
        "Application Support",
        "com.filescoper.app.mas",
      ),
    ];
  }
  if (process.platform === "win32") {
    const local = env.LOCALAPPDATA?.trim() || join(home, "AppData", "Local");
    return [join(local, "FileScoper", "data")];
  }
  const xdg = env.XDG_DATA_HOME?.trim() || join(home, ".local", "share");
  return [join(xdg, "filescoper")];
}

export function resolveDataDir(env: Env = process.env): string {
  return resolveDataDirs(env)[0] ?? "";
}

export function resolveDbPaths(env: Env = process.env): string[] {
  return resolveDataDirs(env).map((dir) => join(dir, DB_FILE_NAME));
}

export function resolveDbPath(env: Env = process.env): string {
  const paths = resolveDbPaths(env);
  return paths.find((candidate) => existsSync(candidate)) ?? paths[0] ?? DB_FILE_NAME;
}

export const MISSING_DB_MESSAGE = `FileScoper's local database was not found on this machine.

The FileScoper desktop app is required: it creates and maintains the on-device index this server reads.
1. Install FileScoper: ${DOWNLOAD_URL}
2. Open FileScoper once and add the folders you want to index.
3. Wait for indexing to finish, then call this tool again.

If FileScoper is already installed with a custom data location, set FILESCOPER_DATA_DIR to its data directory.
This server is read-only: it never uploads files and never modifies your library or index.`;

export const UNAVAILABLE_DB_MESSAGE = `FileScoper's local database could not be opened (it may be busy, locked during a scan, or damaged).

Wait for FileScoper to finish indexing, close other tools using the library, and call this tool again.
If the problem persists, open the FileScoper desktop app and rebuild or repair the library from its settings.
This server is read-only and never modifies the database.`;

export type OpenResult =
  | { ok: true; db: DatabaseSync; path: string }
  | { ok: false; reason: "missing" | "unavailable"; message: string };

export function openDatabase(env: Env = process.env): OpenResult {
  const path = resolveDbPath(env);
  if (!existsSync(path)) {
    return { ok: false, reason: "missing", message: MISSING_DB_MESSAGE };
  }
  try {
    // Read-only handle only. `timeout` avoids hanging forever on a locked database.
    const db = new DatabaseSync(path, { readOnly: true, timeout: 2_000 } as const);
    return { ok: true, db, path };
  } catch {
    return { ok: false, reason: "unavailable", message: UNAVAILABLE_DB_MESSAGE };
  }
}
