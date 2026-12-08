import { pool } from "./index";

export async function seed() {
  // Demo storefront/product/order seeding is intentionally disabled.
  // Only developer-created storefronts are permitted in Looma Marketplace.
  if (pool && typeof pool.end === "function" && process.env.DATABASE_URL) {
    await pool.end();
  }
}

if (
  process.argv[1] &&
  (process.argv[1].endsWith("seed.ts") ||
    process.argv[1].endsWith("seed.js") ||
    process.argv[1].endsWith("seed.mjs"))
) {
  seed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
