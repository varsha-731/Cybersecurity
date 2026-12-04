import postgres from "postgres";

// Created on first use, not at import. `next build` loads every route to read its config and tries to prerender
// pages, and the build environment (e.g. Vercel) often has no DATABASE_URL. While building without one, queries
// stay pending, which Next treats as "this page is dynamic" (just like a real query). At runtime a missing URL
// still fails loudly on the first query.
let client: postgres.Sql | undefined;

const building = () => !process.env.DATABASE_URL && process.env.NEXT_PHASE === "phase-production-build";
const pending = () => new Promise<never>(() => {});

function db() {
  if (!client) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL missing");
    client = postgres(process.env.DATABASE_URL, { max: 5 });
  }
  return client;
}

export const sql = new Proxy(function () {} as unknown as postgres.Sql, {
  // sql`...` and sql(values)
  apply: (_target, _this, args) => (building() ? pending() : (db() as unknown as (...a: unknown[]) => unknown)(...args)),
  // sql.begin, sql.end, sql.unsafe, ...
  get: (_target, prop) => {
    if (building()) return pending;
    const c = db();
    const value = Reflect.get(c, prop, c);
    return typeof value === "function" ? value.bind(c) : value;
  },
});
