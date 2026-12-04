import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Store, Table } from "./index";

// Local stand-in for Supabase: one JSON file for rows, a folder for files.
// Single user, single process. Not for production.

const ROOT = path.join(process.cwd(), ".data");
const DB_FILE = path.join(ROOT, "db.json");
const FILES = path.join(ROOT, "files");

type Row = { id: string } & Record<string, unknown>;
type Db = Record<Table, Row[]>;

const g = globalThis as unknown as { __localDb?: Db };

function db(): Db {
  if (!g.__localDb) {
    fs.mkdirSync(FILES, { recursive: true });
    g.__localDb = fs.existsSync(DB_FILE)
      ? (JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Db)
      : ({} as Db);
  }
  // Files saved, or a server started, before a table existed simply lack it.
  for (const t of ["projects", "scenes", "jobs", "campaigns", "posts", "brands", "activity", "social_accounts", "folders", "integrations", "ai_models"] as Table[]) g.__localDb[t] ??= [];
  return g.__localDb;
}

function save() {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db()));
  fs.renameSync(tmp, DB_FILE);
}

/** Resolve a stored path inside the files folder, refusing anything that escapes it. */
export function localFilePath(p: string): string {
  const full = path.resolve(FILES, p);
  if (!full.startsWith(path.resolve(FILES) + path.sep)) throw new Error("Bad file path");
  return full;
}

export function localStore(): Store {
  return {
    async userId() {
      return "local";
    },
    async insert(table, row) {
      db()[table].push(structuredClone(row) as unknown as Row);
      save();
      return row;
    },
    async update<T>(table: Table, id: string, patch: Partial<T>) {
      const row = db()[table].find((r) => r.id === id);
      if (!row) throw new Error(`Nothing in ${table} with id ${id}`);
      Object.assign(row, patch);
      save();
      return structuredClone(row) as unknown as T;
    },
    async get<T>(table: Table, id: string) {
      // Copies, so a caller holding a row still sees its old values after an update, as with Supabase.
      const row = db()[table].find((r) => r.id === id);
      return row ? (structuredClone(row) as unknown as T) : null;
    },
    async list<T>(table: Table, where: Record<string, string>, orderBy: string, ascending = true) {
      const rows = db()[table].filter((r) => Object.entries(where).every(([k, v]) => r[k] === v));
      rows.sort((a, b) => {
        const x = a[orderBy] as string | number;
        const y = b[orderBy] as string | number;
        return (x < y ? -1 : x > y ? 1 : 0) * (ascending ? 1 : -1);
      });
      return structuredClone(rows) as unknown as T[];
    },
    async remove(table, id) {
      const d = db();
      d[table] = d[table].filter((r) => r.id !== id);
      if (table === "projects") {
        d.scenes = d.scenes.filter((r) => r.project_id !== id);
        d.jobs = d.jobs.filter((r) => r.project_id !== id);
      }
      save();
    },
    async putFile(p, data) {
      const full = localFilePath(p);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, data);
    },
    async readFile(p) {
      return fs.readFileSync(localFilePath(p));
    },
    async signedUrl() {
      return null;
    },
    async removeFolder(dir) {
      fs.rmSync(localFilePath(dir), { recursive: true, force: true });
    },
  };
}
