export type RuntimeAppEnv = "development" | "staging" | "production";

export function resolveRuntimeAppEnv(): RuntimeAppEnv {
  const explicit = (process.env.APP_ENV || "").toLowerCase().trim();
  if (explicit === "production" || explicit === "staging" || explicit === "development") {
    return explicit;
  }
  const vercelEnv = (process.env.VERCEL_ENV || "").toLowerCase().trim();
  if (vercelEnv === "production") return "production";
  if (vercelEnv === "preview") return "staging";
  return "development";
}

export function extractMongoDbName(uri: string): string {
  const withoutQuery = uri.split("?")[0] || "";
  const afterSlash = withoutQuery.split("/").pop() || "";
  return afterSlash.trim().toLowerCase();
}

export function validateEnvironmentIsolation(uri: string): void {
  if (!uri || !uri.trim()) {
    throw new Error("Database configuration error: MONGODB_URI or MONGODB_URL is required.");
  }

  const appEnv = resolveRuntimeAppEnv();
  const dbName = extractMongoDbName(uri);
  const lowerUri = uri.toLowerCase();

  if (appEnv === "production") {
    if (
      dbName.includes("staging") ||
      dbName.includes("dev") ||
      dbName.includes("test") ||
      lowerUri.includes("localhost") ||
      lowerUri.includes("127.0.0.1")
    ) {
      throw new Error(
        `Environment isolation violation: production runtime cannot connect to non-production database '${dbName || "unknown"}'.`
      );
    }

    const jwtSecret = process.env.JWT_SECRET || process.env.AUTH_SECRET || "";
    if (
      jwtSecret.length < 32 ||
      jwtSecret.includes("super_secure") ||
      jwtSecret.includes("REPLACE_WITH") ||
      jwtSecret.includes("change_me")
    ) {
      throw new Error(
        "Security configuration error: production JWT_SECRET/AUTH_SECRET must be at least 32 characters and not a placeholder."
      );
    }
  }

  if (appEnv === "staging") {
    if (dbName === "mother-company-delar" || dbName === "mother_company_erp") {
      throw new Error(
        `Environment isolation violation: staging runtime cannot connect to production database '${dbName}'.`
      );
    }
  }
}

export function getValidatedMongoUri(): string {
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URL || "";
  validateEnvironmentIsolation(uri);
  return uri;
}
