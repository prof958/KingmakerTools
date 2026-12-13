/**
 * Runs once when the Next.js server starts. The desktop app's setup lives in
 * a Node-only module so the Edge build of this file stays clean.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.KT_PGLITE_DIR) {
    const { startDesktopDatabase } = await import("@/lib/desktop/startup");
    await startDesktopDatabase();
  }
}
