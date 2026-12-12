/**
 * Unit tests for placeholder-translate.ts
 *
 * Uses node:test + node:assert/strict (same pattern as sql-classifier.test.ts).
 * Run with: pnpm exec tsx --test services/api/src/data-worker/__tests__/placeholder-translate.test.ts
 *
 * The translator must (a) rescue the exact generated-app failure this shim
 * exists for — SQLite/MySQL-style `?` placeholders against the Postgres data
 * plane — and (b) NEVER rewrite a statement that is already valid Postgres
 * or whose `?` characters are not placeholders.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { translateQuestionPlaceholders } from "../placeholder-translate.js";

describe("translateQuestionPlaceholders — translates the ? dialect", () => {
  it("rewrites the barbershop booking INSERT verbatim from the live failure", () => {
    const sql =
      "INSERT INTO bookings (id, customer_name, customer_email, customer_phone, barber_id, service_id, booking_date, booking_time, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
    const out = translateQuestionPlaceholders(sql, 11);
    assert.equal(
      out,
      "INSERT INTO bookings (id, customer_name, customer_email, customer_phone, barber_id, service_id, booking_date, booking_time, status, notes, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
    );
  });

  it("rewrites a simple WHERE placeholder", () => {
    assert.equal(
      translateQuestionPlaceholders("SELECT * FROM services WHERE id = ?", 1),
      "SELECT * FROM services WHERE id = $1",
    );
  });

  it("ignores ? inside string literals and quoted identifiers", () => {
    const sql = `SELECT 'what?' AS q, "why?" FROM t WHERE id = ?`;
    assert.equal(
      translateQuestionPlaceholders(sql, 1),
      `SELECT 'what?' AS q, "why?" FROM t WHERE id = $1`,
    );
  });

  it("ignores ? inside line and block comments", () => {
    const sql = "SELECT * FROM t -- really?\nWHERE id = ? /* or ? */";
    assert.equal(
      translateQuestionPlaceholders(sql, 1),
      "SELECT * FROM t -- really?\nWHERE id = $1 /* or ? */",
    );
  });

  it("ignores ? inside dollar-quoted strings", () => {
    const sql = "SELECT $$is it ?$$ WHERE id = ?";
    assert.equal(translateQuestionPlaceholders(sql, 1), "SELECT $$is it ?$$ WHERE id = $1");
  });

  it("handles '' escaped quotes inside literals", () => {
    const sql = "SELECT 'it''s ?' FROM t WHERE id = ?";
    assert.equal(translateQuestionPlaceholders(sql, 1), "SELECT 'it''s ?' FROM t WHERE id = $1");
  });
});

describe("translateQuestionPlaceholders — leaves Postgres SQL untouched", () => {
  it("no-op when there are no params", () => {
    const sql = "SELECT COUNT(*) as count FROM services";
    assert.equal(translateQuestionPlaceholders(sql, 0), sql);
  });

  it("no-op when the statement already uses $n placeholders", () => {
    const sql = "SELECT * FROM t WHERE id = $1 AND name = ?";
    assert.equal(translateQuestionPlaceholders(sql, 2), sql);
  });

  it("no-op when the ? count does not equal the param count (jsonb operator)", () => {
    const sql = "SELECT * FROM t WHERE data ? 'key'";
    assert.equal(translateQuestionPlaceholders(sql, 1), sql);
  });

  it("no-op for a jsonb ? operator alongside a $n parameter", () => {
    const sql = "SELECT * FROM t WHERE data ? $1";
    assert.equal(translateQuestionPlaceholders(sql, 1), sql);
  });

  it("no-op when there are more placeholders than params", () => {
    const sql = "INSERT INTO t (a, b) VALUES (?, ?)";
    assert.equal(translateQuestionPlaceholders(sql, 1), sql);
  });

  it("no-op when the sql contains no ? at all", () => {
    const sql = "SELECT * FROM bookings WHERE status != 'cancelled'";
    assert.equal(translateQuestionPlaceholders(sql, 3), sql);
  });
});
