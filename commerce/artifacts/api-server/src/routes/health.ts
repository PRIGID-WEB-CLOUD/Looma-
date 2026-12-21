import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { HealthCheckResponse } from "@workspace/api-zod";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.get(["/healthz", "/health"], async (_req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    const base = HealthCheckResponse.parse({ status: "ok" });
    return res.status(200).json({ ...base, database: "ok" });
  } catch (err) {
    logger.error({ err }, "Health check database connectivity probe failed");
    return res.status(503).json({
      status: "degraded",
      database: "unavailable",
      error: "Database unavailable.",
    });
  }
});

export default router;
