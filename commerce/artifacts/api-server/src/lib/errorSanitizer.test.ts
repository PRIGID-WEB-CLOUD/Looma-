import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import {
  createSchemaRetryGate,
  formatMarketplaceRouteError,
  isDatabaseUnavailableError,
  isHealthCheckPath,
  isSensitiveErrorText,
  sanitizeServerErrorBody,
} from "./errorSanitizer";

test("isSensitiveErrorText detects raw SQL, column names, quota errors, and stack traces", () => {
  assert.equal(
    isSensitiveErrorText(
      'Failed query: select "id", "secret_key_hash" from "stores"\nparams: '
    ),
    true
  );
  assert.equal(
    isSensitiveErrorText(
      "Your account or project has exceeded the quota. Upgrade your plan to increase limits."
    ),
    true
  );
  assert.equal(isSensitiveErrorText("connect ECONNREFUSED 127.0.0.1:5432"), true);
  assert.equal(isSensitiveErrorText("Error: boom\n    at query (db.js:12:4)"), true);
  assert.equal(isSensitiveErrorText("Couldn't delete this order"), false);
  assert.equal(isSensitiveErrorText("Product is not currently published."), false);
});

test("isDatabaseUnavailableError inspects wrapped Drizzle cause chains", () => {
  const neonQuotaErr = Object.assign(
    new Error('Failed query: select "id" from "stores"\nparams: '),
    {
      cause: new Error(
        "Your account or project has exceeded the quota. Upgrade your plan to increase limits."
      ),
    }
  );
  assert.equal(isDatabaseUnavailableError(neonQuotaErr), true);

  const pgConnErr = Object.assign(new Error("connection error"), {
    cause: { code: "53300", message: "too many connections for role" },
  });
  assert.equal(isDatabaseUnavailableError(pgConnErr), true);

  assert.equal(isDatabaseUnavailableError(new Error("Invalid coupon code")), false);
});

test("sanitizeServerErrorBody redacts sensitive 5xx payloads while preserving clean messages", () => {
  const leaked = sanitizeServerErrorBody({
    error: 'Failed query: select "id", "secret_key_hash" from "stores"\nparams: ',
    stack: "Error: ...\n    at foo (bar.ts:1:1)",
    code: "ERR",
  }) as Record<string, unknown>;

  assert.equal(leaked.error, "Internal server error.");
  assert.equal("stack" in leaked, false);
  assert.equal(leaked.code, "ERR");

  const safe = sanitizeServerErrorBody({
    ok: false,
    error: "Firestore returned 403",
  }) as Record<string, unknown>;
  assert.equal(safe.ok, false);
  assert.equal(safe.error, "Firestore returned 403");
});

test("formatMarketplaceRouteError returns 503 for DB outage, preserves 4xx client errors, and hides internals", () => {
  const neonErr = Object.assign(
    new Error('Failed query: select "id", "secret_key_hash" from "stores"'),
    {
      cause: new Error("Your account or project has exceeded the quota."),
    }
  );
  const dbRes = formatMarketplaceRouteError(neonErr, "Failed to load marketplace stores.");
  assert.equal(dbRes.status, 503);
  assert.equal(dbRes.body.code, "DATABASE_UNAVAILABLE");
  assert.ok(!JSON.stringify(dbRes.body).includes("secret_key_hash"));
  assert.ok(!JSON.stringify(dbRes.body).includes("quota"));

  const clientErr = Object.assign(new Error("Coupon code not found or expired."), {
    statusCode: 400,
  });
  const clientRes = formatMarketplaceRouteError(clientErr, "Failed to place offline order.");
  assert.equal(clientRes.status, 400);
  assert.equal(clientRes.body.error, "Coupon code not found or expired.");

  const unknownErr = new Error("Unexpected internal bug");
  const genericRes = formatMarketplaceRouteError(unknownErr, "Failed to load stats.");
  assert.equal(genericRes.status, 500);
  assert.equal(genericRes.body.error, "Failed to load stats.");
});

test("createSchemaRetryGate backs off after failures and permanently skips after success", () => {
  const gate = createSchemaRetryGate(60_000);
  assert.equal(gate.shouldSkip(1_000), false);

  gate.markFailed(1_000);
  assert.equal(gate.shouldSkip(1_500), true);
  assert.equal(gate.shouldSkip(60_999), true);
  assert.equal(gate.shouldSkip(61_000), false);

  gate.markSucceeded();
  assert.equal(gate.isReady(), true);
  assert.equal(gate.shouldSkip(10_000_000), true);
});

test("isHealthCheckPath matches health routes only", () => {
  assert.equal(isHealthCheckPath("/api/health"), true);
  assert.equal(isHealthCheckPath("/api/health/"), true);
  assert.equal(isHealthCheckPath("/api/healthz"), true);
  assert.equal(isHealthCheckPath("/health"), true);
  assert.equal(isHealthCheckPath("/api/marketplace/stores"), false);
});

test("Express /api/health, /api/marketplace/stores, and /api/marketplace/products report DB outages cleanly without SQL leaks", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "commerce-sanitizer-test-"));
  const dbFilePath = path.join(tmpDir, "db.json");
  fs.writeFileSync(dbFilePath, JSON.stringify({ stores: [], products: [] }), "utf8");

  delete process.env.DATABASE_URL;
  process.env.DB_FALLBACK_FILE = dbFilePath;
  process.env.LOG_LEVEL = "silent";

  const { default: app } = await import("../app");
  const { db, storesTable } = await import("@workspace/db");

  const server = await new Promise<import("node:http").Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Healthy DB -> /api/health returns 200 ok
    const healthyRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthyRes.status, 200);
    const healthyBody = (await healthyRes.json()) as { status: string; database: string };
    assert.equal(healthyBody.status, "ok");
    assert.equal(healthyBody.database, "ok");

    // 2. Simulate Neon quota outage on db.select
    const neonError = Object.assign(
      new Error(
        'Failed query: select "id", "publishable_key", "secret_key_hash" from "stores"\nparams: '
      ),
      {
        cause: new Error(
          "Your account or project has exceeded the quota. Upgrade your plan to increase limits."
        ),
      }
    );

    const queryChainProto = Object.getPrototypeOf(db.select().from(storesTable));
    const origThen = queryChainProto.then;

    queryChainProto.then = function (this: unknown, resolve: unknown, reject: unknown) {
      return Promise.reject(neonError).then(resolve as any, reject as any);
    };

    try {
      // /api/marketplace/stores -> 503 with sanitized body (no SQL / secret_key_hash)
      const storesRes = await fetch(`${baseUrl}/api/marketplace/stores`);
      assert.equal(storesRes.status, 503);
      const storesRaw = await storesRes.text();
      assert.ok(!storesRaw.includes("Failed query"), "stores response must not leak SQL");
      assert.ok(!storesRaw.includes("secret_key_hash"), "stores response must not leak column names");
      assert.ok(!storesRaw.includes("quota"), "stores response must not leak Neon quota message");
      const storesJson = JSON.parse(storesRaw) as { code: string; error: string };
      assert.equal(storesJson.code, "DATABASE_UNAVAILABLE");

      // /api/marketplace/products -> 503 (must NOT silently return 200 with count: 0!)
      const productsRes = await fetch(`${baseUrl}/api/marketplace/products`);
      assert.equal(productsRes.status, 503);
      const productsRaw = await productsRes.text();
      assert.ok(!productsRaw.includes("Failed query"), "products response must not leak SQL");
      assert.ok(!productsRaw.includes("secret_key_hash"), "products response must not leak column names");
      const productsJson = JSON.parse(productsRaw) as { code: string; error: string };
      assert.equal(productsJson.code, "DATABASE_UNAVAILABLE");

      // /api/marketplace/stats -> 503 (must NOT silently return 200 with zeros!)
      const statsRes = await fetch(`${baseUrl}/api/marketplace/stats`);
      assert.equal(statsRes.status, 503);
    } finally {
      queryChainProto.then = origThen;
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
