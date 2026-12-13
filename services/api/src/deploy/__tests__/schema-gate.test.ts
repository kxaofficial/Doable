/**
 * Unit tests for schema-gate.ts (publish-time schema gate).
 *
 * Uses node:test + node:assert/strict (same pattern as the data-worker tests).
 * Run with: pnpm exec tsx --test services/api/src/deploy/__tests__/schema-gate.test.ts
 *
 * The gate exists because a generated app shipped with ZERO database tables
 * (build AI never ran data.migrate) and the platform published it anyway —
 * every runtime data call then failed. These tests pin: (a) the scanner
 * finds the tables an app actually references, including the barbershop
 * app's exact SQL; (b) CTEs, set-returning functions, and platform-internal
 * tables are not flagged; (c) the gate blocks exactly the confirmed-missing
 * tables and fails open when introspection is unavailable.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  usesDataSdk,
  extractReferencedTables,
  findMissingTables,
  checkSchemaGate,
} from "../schema-gate.js";
import type { WorkerExec } from "../../data-worker/migrate.js";
import type { WorkerResponse } from "../../data-worker/types.js";

// The demo barbershop app's data module, reduced to its real SQL (verbatim
// statement shapes from the published bundle, incl. the runtime DDL attempt).
const BARBERSHOP_DB = `
import { db } from "@doable/data";
export async function init() {
  await db.query(\`CREATE TABLE IF NOT EXISTS barbers (id TEXT PRIMARY KEY)\`);
  await db.query("SELECT COUNT(*) as count FROM barbers");
  await db.query("INSERT INTO barbers (id, name, specialty, is_active) VALUES (?, ?, ?, ?)", ["b1", "Marcus", "Fade", 1]);
  await db.query("SELECT COUNT(*) as count FROM services");
  await db.query("INSERT INTO services (id, name, description, duration_minutes, price, is_active) VALUES (?, ?, ?, ?, ?, ?)", ["s1", "Cut", "", 30, 25, 1]);
  await db.query("INSERT INTO bookings (id, customer_name, customer_email, customer_phone, barber_id, service_id, booking_date, booking_time, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", []);
  await db.query("SELECT id FROM bookings WHERE booking_date = ? AND status = 'confirmed' ORDER BY booking_time", ["2026-12-14"]);
  await db.query("SELECT id FROM bookings WHERE status != 'cancelled' ORDER BY booking_date DESC, booking_time", []);
}
`;

describe("usesDataSdk", () => {
  it("detects the SDK import and db.query usage", () => {
    assert.equal(usesDataSdk(BARBERSHOP_DB), true);
    assert.equal(usesDataSdk("export const x = 1;"), false);
  });
});

describe("extractReferencedTables", () => {
  it("finds exactly the barbershop app's three tables", () => {
    assert.deepEqual(extractReferencedTables(BARBERSHOP_DB), ["barbers", "bookings", "services"]);
  });

  it("handles JOINs, UPDATE, schema qualifiers and quoted identifiers", () => {
    const sql = `
      const a = await db.query("SELECT * FROM public.orders o JOIN \\"OrderItems\\" i ON i.order_id = o.id");
      const b = await db.query("UPDATE customers SET name = $1 WHERE id = $2", []);
    `;
    assert.deepEqual(extractReferencedTables(sql), ["customers", "orderitems", "orders"]);
  });

  it("excludes CTE names and set-returning functions", () => {
    const sql = `
      const r = await db.query(\`WITH todays AS (SELECT * FROM bookings WHERE booking_date = $1)
        SELECT * FROM todays CROSS JOIN generate_series(1, 3) AS g\`, []);
    `;
    assert.deepEqual(extractReferencedTables(sql), ["bookings"]);
  });

  it("ignores platform-internal _doable_ tables", () => {
    const sql = `await db.query("SELECT sql_hash FROM _doable_migrations WHERE migration_id = 'x'");`;
    assert.deepEqual(extractReferencedTables(sql), []);
  });
});

describe("findMissingTables", () => {
  it("is case-insensitive and sorted", () => {
    assert.deepEqual(findMissingTables(["Bookings", "services"], ["bookings"]), ["services"]);
    assert.deepEqual(findMissingTables(["bookings"], ["bookings"]), []);
  });
});

/** Fake worker exec whose catalog contains exactly `existing` tables. */
function fakeExec(existing: string[]): WorkerExec {
  return async (req) => {
    const sql = req.sql ?? "";
    let rows: unknown[] = [];
    if (sql.includes("pg_class")) {
      rows = existing.map((tablename) => ({ tablename, rowsecurity: true }));
    } else if (sql.includes("count(*)")) {
      rows = [{ n: 0 }];
    }
    return { id: "test", ok: true, rows, rowCount: rows.length, fields: [], notices: [] } as WorkerResponse;
  };
}

describe("checkSchemaGate", () => {
  let dir = "";
  before(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "schema-gate-"));
    await mkdir(path.join(dir, "src"), { recursive: true });
    await writeFile(path.join(dir, "src", "db.ts"), BARBERSHOP_DB);
    await writeFile(path.join(dir, "src", "plain.ts"), "export const y = 'FROM nowhere';\n");
  });
  after(async () => { await rm(dir, { recursive: true, force: true }); });

  it("blocks when the schema is empty (the live barbershop failure)", async () => {
    const res = await checkSchemaGate("proj", dir, fakeExec([]));
    assert.deepEqual(res.referenced, ["barbers", "bookings", "services"]);
    assert.deepEqual(res.missing, ["barbers", "bookings", "services"]);
    assert.equal(res.skipped, false);
  });

  it("passes when every referenced table exists", async () => {
    const res = await checkSchemaGate("proj", dir, fakeExec(["barbers", "bookings", "services"]));
    assert.deepEqual(res.missing, []);
  });

  it("names only the missing tables", async () => {
    const res = await checkSchemaGate("proj", dir, fakeExec(["services"]));
    assert.deepEqual(res.missing, ["barbers", "bookings"]);
  });

  it("fails open when introspection throws", async () => {
    const boom: WorkerExec = async () => { throw new Error("worker unavailable"); };
    const res = await checkSchemaGate("proj", dir, boom);
    assert.equal(res.skipped, true);
    assert.deepEqual(res.missing, []);
  });

  it("is a no-op for a project with no data usage", async () => {
    const empty = await mkdtemp(path.join(tmpdir(), "schema-gate-empty-"));
    try {
      await writeFile(path.join(empty, "app.ts"), "export const z = 1;\n");
      const res = await checkSchemaGate("proj", empty, fakeExec([]));
      assert.deepEqual(res, { referenced: [], missing: [], skipped: false });
    } finally {
      await rm(empty, { recursive: true, force: true });
    }
  });
});
