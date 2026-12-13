import type { PrismaClient } from "@/generated/prisma/client";
// Relative import: prisma/seed.ts runs this under plain tsx in Docker.
import { SEED_ITEMS } from "./pf2e/seed-items";

/**
 * Create the default campaign and treasury if missing, and load the item
 * catalog. Idempotent: safe to run on every start.
 */
export async function seedDatabase(
  prisma: PrismaClient,
  log: (msg: string) => void = console.log
): Promise<void> {
  log("🌱 Seeding database...");

  // 1. Ensure a campaign exists
  let campaign = await prisma.campaign.findFirst({
    orderBy: { createdAt: "asc" },
  });

  if (!campaign) {
    campaign = await prisma.campaign.create({
      data: { name: "Kingmaker" },
    });
    log(`  ✅ Created campaign: ${campaign.name}`);

    // Create party treasury (wallet with no character)
    await prisma.wallet.create({
      data: {
        campaignId: campaign.id,
        cp: 0,
        sp: 0,
        gp: 0,
        pp: 0,
      },
    });
    log("  ✅ Created party treasury wallet");
  } else {
    log(`  ℹ️  Campaign already exists: ${campaign.name}`);
  }

  // 2. Seed item catalog (create by name to be idempotent)
  const existingNames = new Set(
    (await prisma.item.findMany({ select: { name: true } })).map((i) => i.name)
  );
  const missing = SEED_ITEMS.filter((item) => !existingNames.has(item.name));

  for (const item of missing) {
    await prisma.item.create({
      data: {
        name: item.name,
        bulkValue: item.bulkValue,
        isBulkLight: item.isBulkLight,
        level: item.level,
        rarity: item.rarity,
        traits: item.traits,
        category: item.category,
        valueCp: item.valueCp,
        isInvestable: item.isInvestable,
        containerCapacity: item.containerCapacity,
        containerBulkReduction: item.containerBulkReduction,
        description: item.description,
      },
    });
  }

  log(
    `  ✅ Items: ${missing.length} created, ${SEED_ITEMS.length - missing.length} already existed`
  );
  log("🌱 Seed complete!");
}
