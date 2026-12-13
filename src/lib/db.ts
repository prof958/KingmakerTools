import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pglite: PGlite | undefined;
};

/**
 * The desktop app runs Postgres in-process with PGlite, storing its files in
 * KT_PGLITE_DIR. Docker and local dev keep using a real Postgres server.
 */
export const usingPGlite = Boolean(process.env.KT_PGLITE_DIR);

/** The single PGlite instance for this process (desktop app only). */
export function getPGlite(): PGlite {
  if (!globalForPrisma.pglite) {
    globalForPrisma.pglite = new PGlite(process.env.KT_PGLITE_DIR!);
  }
  return globalForPrisma.pglite;
}

function createPrismaClient(): PrismaClient {
  if (usingPGlite) {
    return new PrismaClient({ adapter: new PrismaPGlite(getPGlite()) });
  }
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// PGlite owns its data folder, so a second instance in the same process would
// corrupt it: always share the client in that mode, not just in dev.
if (process.env.NODE_ENV !== "production" || usingPGlite) {
  globalForPrisma.prisma = prisma;
}
