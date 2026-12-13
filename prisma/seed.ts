/**
 * Database seed script
 * Run with: npm run db:seed  (or directly: npx tsx prisma/seed.ts)
 *
 * Seeds the catalog items table with common PF2e items.
 * Also creates the default campaign and treasury wallet.
 * The desktop app runs the same seedDatabase() on every start.
 */

// Run outside the Prisma CLI (which loads .env itself via prisma.config.ts),
// so this file has to load it directly or DATABASE_URL is undefined and pg
// fails with an opaque "client password must be a string".
import "dotenv/config";

import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { seedDatabase } from "../src/lib/seed";

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  await seedDatabase(prisma);

  await prisma.$disconnect();
  await pool.end();
}

main().catch((e) => {
  console.error("❌ Seed failed:", e);
  process.exit(1);
});
