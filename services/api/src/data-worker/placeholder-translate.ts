/**
 * Placeholder dialect translation for the per-app data plane.
 *
 * Generated apps are written by an AI, and a recurring failure mode is SQL
 * written in the SQLite/MySQL placeholder dialect — `VALUES (?, ?, ?)` —
 * while the per-app database is Postgres (PGlite), which only accepts
 * positional `$1, $2, …` parameters. The statement then dies at parse time
 * (`syntax error at or near ","`) even though the app's intent is perfectly
 * clear, and every read/write in the app fails the same way. This is the
 * write-side twin of the numeric-coercion shim in index.ts: fix the dialect
 * mismatch ONCE, at the single choke point every per-app query flows
 * through, instead of relying on every generated app getting it right.
 *
 * The translation is deliberately conservative — it rewrites ONLY when the
 * statement is unambiguously written in the `?` dialect:
 *   - the caller supplied at least one parameter, AND
 *   - the statement contains NO `$<digit>` positional parameter of its own
 *     (a statement already in the Postgres dialect is never touched), AND
 *   - the number of bare `?` placeholders outside string literals, quoted
 *     identifiers, comments, and dollar-quoted strings EXACTLY equals the
 *     parameter count, AND
 *   - the statement contains no jsonb existence operator (`?`, `?|`, `?&`
 *     used as an operator — recognised by a `?` directly followed by `|`,
 *     `&`, or a string literal, the shapes a placeholder never takes).
 * In every other case the SQL is returned byte-for-byte unchanged, i.e.
 * today's behaviour is the fail-safe.
 */
export function translateQuestionPlaceholders(sql: string, paramCount: number): string {
  if (paramCount <= 0 || !sql.includes("?")) return sql;

  const candidates: number[] = []; // offsets of bare `?` placeholders
  let hasPositional = false;

  const n = sql.length;
  let i = 0;
  while (i < n) {
    const ch = sql[i]!;

    // Line comment: -- … \n
    if (ch === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i + 2);
      i = end === -1 ? n : end + 1;
      continue;
    }
    // Block comment: /* … */ (Postgres allows nesting)
    if (ch === "/" && sql[i + 1] === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") { depth++; i += 2; }
        else if (sql[i] === "*" && sql[i + 1] === "/") { depth--; i += 2; }
        else i++;
      }
      continue;
    }
    // Single-quoted string literal. An immediately preceding E/e (E'…')
    // makes backslash an escape character; '' is always an escaped quote.
    if (ch === "'") {
      const backslashEscapes = i > 0 && (sql[i - 1] === "E" || sql[i - 1] === "e");
      i++;
      while (i < n) {
        if (backslashEscapes && sql[i] === "\\") { i += 2; continue; }
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    // Double-quoted identifier: "…" with "" as an escaped quote.
    if (ch === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '"') {
          if (sql[i + 1] === '"') { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    // Dollar constructs: $n positional parameter, or $tag$…$tag$ quoted string.
    if (ch === "$") {
      const rest = sql.slice(i + 1);
      const positional = /^\d+/.exec(rest);
      if (positional) {
        hasPositional = true;
        i += 1 + positional[0].length;
        continue;
      }
      const tag = /^[A-Za-z_][A-Za-z0-9_]*\$/.exec(rest) ?? /^\$/.exec(rest);
      if (tag) {
        const delim = "$" + tag[0];
        const end = sql.indexOf(delim, i + delim.length);
        i = end === -1 ? n : end + delim.length;
        continue;
      }
      i++;
      continue;
    }
    if (ch === "?") {
      // jsonb existence operators: `?|`, `?&`, and `?` directly followed by a
      // string literal (data ? 'key'). A placeholder never takes these
      // shapes — bail out entirely rather than guess.
      const next = sql[i + 1];
      if (next === "|" || next === "&") return sql;
      let j = i + 1;
      while (j < n && (sql[j] === " " || sql[j] === "\t" || sql[j] === "\n" || sql[j] === "\r")) j++;
      if (sql[j] === "'") return sql;
      candidates.push(i);
      i++;
      continue;
    }
    i++;
  }

  if (hasPositional) return sql;
  if (candidates.length !== paramCount) return sql;

  // Rewrite in one pass, numbering placeholders in order of appearance.
  let out = "";
  let last = 0;
  candidates.forEach((pos, idx) => {
    out += sql.slice(last, pos) + "$" + String(idx + 1);
    last = pos + 1;
  });
  out += sql.slice(last);
  return out;
}
