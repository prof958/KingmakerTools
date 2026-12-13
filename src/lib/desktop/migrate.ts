import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";

/**
 * Apply prisma/migrations/* to an embedded PGlite database, in order, once
 * each. The Prisma CLI can't talk to an in-process database, so the desktop
 * app does what `prisma migrate deploy` does: it records applied migrations
 * in Prisma's own _prisma_migrations table, with the same columns.
 */
export async function applyMigrations(
  db: PGlite,
  migrationsDir: string,
  log: (msg: string) => void = console.log
): Promise<number> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" VARCHAR(36) PRIMARY KEY NOT NULL,
      "checksum" VARCHAR(64) NOT NULL,
      "finished_at" TIMESTAMPTZ,
      "migration_name" VARCHAR(255) NOT NULL,
      "logs" TEXT,
      "rolled_back_at" TIMESTAMPTZ,
      "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    );
  `);

  const applied = new Set(
    (
      await db.query<{ migration_name: string }>(
        `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
      )
    ).rows.map((r) => r.migration_name)
  );

  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const names = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  let count = 0;
  for (const name of names) {
    if (applied.has(name)) continue;
    const sql = await readFile(
      path.join(migrationsDir, name, "migration.sql"),
      "utf8"
    );
    const { createHash, randomUUID } = await import("node:crypto");
    const checksum = createHash("sha256").update(sql).digest("hex");
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query(
        `INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
         VALUES ($1, $2, $3, now(), 1)`,
        [randomUUID(), checksum, name]
      );
    });
    log(`  ✅ Applied migration ${name}`);
    count++;
  }
  return count;
}
