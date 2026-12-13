import { getPGlite, prisma } from "@/lib/db";
import { applyMigrations } from "@/lib/desktop/migrate";
import { seedDatabase } from "@/lib/seed";

/**
 * Desktop app (embedded PGlite database): bring the schema up to date and load
 * the item catalog before the first request, which Docker does with the
 * Prisma CLI. Then wait for the app to ask for a clean shutdown.
 */
export async function startDesktopDatabase(): Promise<void> {
  const migrationsDir = process.env.KT_MIGRATIONS_DIR;
  if (!migrationsDir) throw new Error("KT_MIGRATIONS_DIR is not set");

  await applyMigrations(getPGlite(), migrationsDir);
  await seedDatabase(prisma);

  // In Electron's utility process, the app asks for a clean shutdown so the
  // database files are flushed and closed before the process exits.
  const parentPort = (
    process as unknown as {
      parentPort?: {
        on(event: "message", cb: (e: { data: unknown }) => void): void;
      };
    }
  ).parentPort;
  parentPort?.on("message", async (e) => {
    if ((e.data as { type?: string } | null)?.type !== "shutdown") return;
    try {
      await prisma.$disconnect();
      await getPGlite().close();
    } finally {
      process.exit(0);
    }
  });
}
