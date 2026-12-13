/**
 * Publish-time schema gate (generated-app data persistence fix, 2026-12-12).
 *
 * The failure this prevents: a generated app whose code queries tables that
 * were never created. Schema creation is build-time-only (the `data.migrate`
 * MCP tool) and prompt-driven — the build AI can skip it, claim it ran, and
 * the platform previously published the broken app anyway. The app then fails
 * EVERY data call at runtime (relation "<table>" does not exist) while
 * looking successful. Investigation: kxai-bot-generated-app-data/report.md
 * (defects 1+3) and report-2.md.
 *
 * This gate runs in the deploy pipeline AFTER a successful build and BEFORE
 * the adapter copies anything to the serving directory: it scans the project
 * source for tables referenced through the @doable/data SDK, introspects the
 * project's real schema, and fails the deployment — naming the missing
 * tables — if any referenced table does not exist. Publishing a data-broken
 * app becomes impossible; the fix (run data.migrate, then redeploy) is
 * stated in the error.
 *
 * Posture:
 *  - No data-SDK usage in source → gate is a no-op (static apps unaffected).
 *  - Introspection/executor failure → gate FAILS OPEN with a warning log.
 *    A worker hiccup must not block unrelated deploys; the gate exists to
 *    catch a *confirmed* empty/missing schema, not to add a new outage mode.
 *  - Confirmed missing tables → hard fail. That state is never legitimate:
 *    the runtime endpoint rejects DDL, so the tables cannot appear later.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { introspectSchema } from "../data-worker/schema.js";
import type { WorkerExec } from "../data-worker/migrate.js";
import type { WorkerRequest } from "../data-worker/types.js";

/** Function names / keywords that can legally follow FROM/JOIN but are not tables. */
const NOT_TABLES = new Set([
  "select", "values", "lateral", "unnest", "generate_series", "generate_subscripts",
  "jsonb_each", "jsonb_each_text", "jsonb_object_keys", "jsonb_array_elements",
  "jsonb_array_elements_text", "json_object_keys", "regexp_split_to_table",
  "information_schema", "pg_catalog", "pg_class", "pg_namespace", "pg_indexes",
  "pg_policies", "dual",
]);

const SOURCE_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);
const SKIP_DIRS = new Set(["node_modules", "dist", ".doable", ".git", "build", ".next"]);

/** True when a source file talks to the per-app database at all. */
export function usesDataSdk(source: string): boolean {
  return (
    source.includes("@doable/data") ||
    /\bdb\.query\s*\(/.test(source) ||
    /\bdb\.admin\.query\s*\(/.test(source) ||
    /\bdata\.query\s*\(/.test(source)
  );
}

/**
 * Extract table names referenced by SQL in one source file.
 *
 * Conservative by design: matches FROM / JOIN / INTO / UPDATE targets in
 * SQL-looking text, drops schema qualifiers (public.foo → foo), quoted
 * identifiers are unquoted, CTE names defined in the same file are excluded,
 * and platform-internal `_doable_*` tables are ignored. False positives are
 * still possible (e.g. the word FROM inside prose in a data file) — the
 * caller only runs this on files that use the data SDK, and a false positive
 * fails a deploy loudly with the table named, which is recoverable, whereas
 * the silent breakage this replaces was not.
 */
export function extractReferencedTables(source: string): string[] {
  const ctes = new Set<string>();
  for (const m of source.matchAll(/\b(?:WITH|,)\s+"?([A-Za-z_][A-Za-z0-9_]*)"?\s+AS\s*\(/gi)) {
    ctes.add(m[1]!.toLowerCase());
  }
  const found = new Set<string>();
  // Note: quotes may be backslash-escaped (\\") — that is how a quoted
  // identifier appears in the raw bytes of a source file's string literal.
  const re =
    /\b(?:FROM|JOIN|INTO|UPDATE)\s+(?:ONLY\s+)?(?:\\?"([^"\\]+)\\?"|([A-Za-z_][A-Za-z0-9_]*)(?:\s*\.\s*(?:\\?"([^"\\]+)\\?"|([A-Za-z_][A-Za-z0-9_]*)))?)/gi;
  for (const m of source.matchAll(re)) {
    const raw = (m[3] ?? m[4] ?? m[1] ?? m[2] ?? "").toLowerCase();
    // A real table identifier is a plain SQL name — this also drops the
    // `from "@doable/data"` import specifier, URLs, and file paths.
    if (!/^[a-z_][a-z0-9_]*$/.test(raw)) continue;
    if (NOT_TABLES.has(raw) || ctes.has(raw)) continue;
    if (raw.startsWith("_doable_")) continue;
    found.add(raw);
  }
  return [...found].sort();
}

/** Tables referenced by the app but absent from the project's real schema. */
export function findMissingTables(referenced: string[], existing: string[]): string[] {
  const have = new Set(existing.map((t) => t.toLowerCase()));
  return referenced.filter((t) => !have.has(t.toLowerCase())).sort();
}

export interface SchemaGateResult {
  /** Tables the app references (empty when the app uses no data SDK). */
  referenced: string[];
  /** Referenced tables confirmed missing from the project schema. */
  missing: string[];
  /** True when introspection failed and the gate deliberately did not block. */
  skipped: boolean;
}

/** Recursively collect source-file contents under a project directory. */
async function readProjectSources(projectDir: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) await walk(p);
      } else if (e.isFile() && SOURCE_EXTS.has(path.extname(e.name))) {
        try {
          out.push(await readFile(p, "utf8"));
        } catch { /* unreadable file — the build already succeeded; skip it */ }
      }
    }
  }
  await walk(projectDir);
  return out;
}

/**
 * Run the gate for one project. `exec` is injectable for tests; production
 * uses the real worker pool, exactly like routes/app-data.ts.
 */
/** Production executor: the real worker pool, loaded lazily so this
 *  module's scanner/gate logic carries no hard dependency on pool startup. */
async function defaultExec(projectId: string): Promise<WorkerExec> {
  const { runOnProject } = await import("../data-worker/pool.js");
  return (req: Omit<WorkerRequest, "id">) => runOnProject(projectId, req);
}

export async function checkSchemaGate(
  projectId: string,
  projectDir: string,
  exec?: WorkerExec,
): Promise<SchemaGateResult> {
  const sources = await readProjectSources(projectDir);
  const referenced = new Set<string>();
  for (const src of sources) {
    if (!usesDataSdk(src)) continue;
    for (const t of extractReferencedTables(src)) referenced.add(t);
  }
  const referencedList = [...referenced].sort();
  if (referencedList.length === 0) {
    return { referenced: [], missing: [], skipped: false };
  }
  try {
    exec ??= await defaultExec(projectId);
    const schema = await introspectSchema(exec);
    const existing = schema.tables.map((t) => t.name);
    return { referenced: referencedList, missing: findMissingTables(referencedList, existing), skipped: false };
  } catch (err) {
    console.warn(
      `[schema-gate] introspection failed for project ${projectId}; deploy not blocked:`,
      (err as Error).message ?? err,
    );
    return { referenced: referencedList, missing: [], skipped: true };
  }
}

/** Error thrown by the pipeline when the gate confirms missing tables. */
export class SchemaTablesMissingError extends Error {
  readonly code = "schema_tables_missing" as const;
  constructor(readonly missing: string[]) {
    super(
      `Cannot publish: this app queries database table(s) that do not exist yet: ${missing.join(", ")}. ` +
        `Tables are created at build time with the data.migrate tool — run the migration for the missing table(s), ` +
        `verify with data.schema, then deploy again. (The runtime data endpoint rejects CREATE TABLE, so the app cannot create them itself.)`,
    );
    this.name = "SchemaTablesMissingError";
  }
}
