export interface ErrorCauseDetails {
  message?: string;
  code?: string;
}

const SENSITIVE_ERROR_PATTERNS: RegExp[] = [
  /failed query:/i,
  /\bselect\s+["`a-z0-9_.*,\s]+\s+from\s+["`a-z0-9_]+/i,
  /\binsert\s+into\s+["`a-z0-9_]+/i,
  /\bupdate\s+["`a-z0-9_]+\s+set\b/i,
  /\bdelete\s+from\s+["`a-z0-9_]+/i,
  /\nparams:/i,
  /\bsecret_key_hash\b/i,
  /\bpublishable_key\b/i,
  /\bpassword_hash\b/i,
  /\bbuyer_firebase_uid\b/i,
  /\bviolates\s+(?:foreign key|unique|not-null|check)\s+constraint\b/i,
  /\brelation\s+"[^"]+"\s+does not exist\b/i,
  /\bcolumn\s+"[^"]+"\s+does not exist\b/i,
  /\bexceeded the quota\b/i,
  /\bupgrade your plan\b/i,
  /\.neon\.tech\b/i,
  /\bhyperdrive\b/i,
  /\bECONNREFUSED\b/i,
  /\bETIMEDOUT\b/i,
  /\bENOTFOUND\b/i,
  /\n\s+at\s+\S+\s+\(/,
];

const DB_UNAVAILABLE_PATTERNS: RegExp[] = [
  /exceeded the quota/i,
  /upgrade your plan/i,
  /too many connections/i,
  /connection terminated/i,
  /connection timeout/i,
  /timeout exceeded when trying to connect/i,
  /database is not configured/i,
  /postgresql connection is not configured/i,
  /ECONNREFUSED/i,
  /ETIMEDOUT/i,
  /ECONNRESET/i,
  /ENOTFOUND/i,
  /remaining connection slots/i,
  /cannot execute .* in a read-only transaction/i,
  /failed query:/i,
];

const DB_UNAVAILABLE_PG_CODES = new Set([
  "08000",
  "08001",
  "08003",
  "08004",
  "08006",
  "08007",
  "08P01",
  "53000",
  "53100",
  "53200",
  "53300",
  "53400",
  "57P01",
  "57P02",
  "57P03",
]);

function collectErrorSignals(err: unknown): { messages: string[]; codes: string[] } {
  const messages: string[] = [];
  const codes: string[] = [];
  const visited = new Set<unknown>();
  let current: unknown = err;
  let depth = 0;

  while (current && depth < 5 && !visited.has(current)) {
    visited.add(current);
    if (typeof current === "string") {
      messages.push(current);
      break;
    }
    if (typeof current === "object") {
      const rec = current as Record<string, unknown>;
      if (typeof rec.message === "string" && rec.message.trim()) {
        messages.push(rec.message);
      }
      if (typeof rec.detail === "string" && rec.detail.trim()) {
        messages.push(rec.detail);
      }
      if (typeof rec.code === "string" && rec.code.trim()) {
        codes.push(rec.code.trim());
      }
      current = rec.cause;
      depth += 1;
      continue;
    }
    break;
  }

  return { messages, codes };
}

export function isSensitiveErrorText(text: string): boolean {
  if (!text) return false;
  return SENSITIVE_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

export function isDatabaseUnavailableError(err: unknown): boolean {
  const { messages, codes } = collectErrorSignals(err);
  if (codes.some((code) => DB_UNAVAILABLE_PG_CODES.has(code))) {
    return true;
  }
  return messages.some((msg) => DB_UNAVAILABLE_PATTERNS.some((pattern) => pattern.test(msg)));
}

export function sanitizeServerErrorBody(
  body: unknown,
  fallbackMessage = "Internal server error."
): unknown {
  if (typeof body === "string") {
    return isSensitiveErrorText(body) ? fallbackMessage : body;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return body;
  }

  const record = body as Record<string, unknown>;
  let mutated = false;
  const copy: Record<string, unknown> = { ...record };

  if (typeof copy.error === "string" && isSensitiveErrorText(copy.error)) {
    copy.error = fallbackMessage;
    mutated = true;
  }
  if (typeof copy.message === "string" && isSensitiveErrorText(copy.message)) {
    copy.message = fallbackMessage;
    mutated = true;
  }
  if ("stack" in copy) {
    delete copy.stack;
    mutated = true;
  }

  return mutated ? copy : body;
}

export function formatMarketplaceRouteError(
  err: unknown,
  fallbackMessage: string
): { status: number; body: { error: string; code: string } } {
  const errObj = err && typeof err === "object" ? (err as Record<string, unknown>) : null;
  const explicitStatus =
    typeof errObj?.statusCode === "number" && errObj.statusCode >= 400 && errObj.statusCode < 500
      ? errObj.statusCode
      : null;

  if (explicitStatus !== null) {
    const rawMsg = typeof errObj?.message === "string" ? errObj.message.trim() : "";
    const safeMsg = rawMsg && !isSensitiveErrorText(rawMsg) ? rawMsg : fallbackMessage;
    return {
      status: explicitStatus,
      body: { error: safeMsg, code: "REQUEST_ERROR" },
    };
  }

  if (isDatabaseUnavailableError(err)) {
    return {
      status: 503,
      body: {
        error: "Marketplace data is temporarily unavailable. Please try again shortly.",
        code: "DATABASE_UNAVAILABLE",
      },
    };
  }

  return {
    status: 500,
    body: {
      error: fallbackMessage,
      code: "INTERNAL_ERROR",
    },
  };
}

export interface SchemaRetryGate {
  shouldSkip(nowMs?: number): boolean;
  markSucceeded(): void;
  markFailed(nowMs?: number): void;
  isReady(): boolean;
  reset(): void;
}

export function createSchemaRetryGate(cooldownMs = 60_000): SchemaRetryGate {
  let ready = false;
  let lastFailedAtMs: number | null = null;

  return {
    shouldSkip(nowMs = Date.now()): boolean {
      if (ready) return true;
      if (lastFailedAtMs === null) return false;
      return nowMs - lastFailedAtMs < cooldownMs;
    },
    markSucceeded(): void {
      ready = true;
      lastFailedAtMs = null;
    },
    markFailed(nowMs = Date.now()): void {
      lastFailedAtMs = nowMs;
    },
    isReady(): boolean {
      return ready;
    },
    reset(): void {
      ready = false;
      lastFailedAtMs = null;
    },
  };
}

export function isHealthCheckPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  return (
    normalized === "/api/health" ||
    normalized === "/api/healthz" ||
    normalized === "/health" ||
    normalized === "/healthz"
  );
}
