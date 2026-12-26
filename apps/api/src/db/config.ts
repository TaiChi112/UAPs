import { z } from "zod";

const dbEnvironmentSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1).optional(),
  DATABASE_SCHEMA: z.string().min(1).default("public"),
  PGPOOL_MAX: z.coerce.number().int().positive().default(10),
  PGPOOL_CONNECTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(5000),
  PGPOOL_IDLE_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(10000),
});

export type DbEnvConfig = {
  readonly databaseUrl: string;
  readonly directUrl: string;
  readonly databaseSchema: string;
  readonly pgPoolMax: number;
  readonly pgPoolConnectionTimeoutMs: number;
  readonly pgPoolIdleTimeoutMs: number;
};

let cachedDbEnv: { rawUrl: string; config: DbEnvConfig } | null = null;

export const getDbEnv = (env: NodeJS.ProcessEnv = process.env): DbEnvConfig => {
  const currentUrl = env.DATABASE_URL ?? "";
  if (env === process.env && cachedDbEnv && cachedDbEnv.rawUrl === currentUrl) {
    return cachedDbEnv.config;
  }

  const parsedEnvironment = dbEnvironmentSchema.safeParse(env);

  if (!parsedEnvironment.success) {
    throw new Error(
      `Invalid database environment configuration: ${parsedEnvironment.error.message}`,
    );
  }

  const config: DbEnvConfig = {
    databaseUrl: parsedEnvironment.data.DATABASE_URL,
    directUrl:
      parsedEnvironment.data.DIRECT_URL ?? parsedEnvironment.data.DATABASE_URL,
    databaseSchema: parsedEnvironment.data.DATABASE_SCHEMA,
    pgPoolMax: parsedEnvironment.data.PGPOOL_MAX,
    pgPoolConnectionTimeoutMs:
      parsedEnvironment.data.PGPOOL_CONNECTION_TIMEOUT_MS,
    pgPoolIdleTimeoutMs: parsedEnvironment.data.PGPOOL_IDLE_TIMEOUT_MS,
  };

  if (env === process.env) {
    cachedDbEnv = { rawUrl: currentUrl, config };
  }

  return config;
};

export const dbEnv: DbEnvConfig = {
  get databaseUrl() {
    return getDbEnv().databaseUrl;
  },
  get directUrl() {
    return getDbEnv().directUrl;
  },
  get databaseSchema() {
    return getDbEnv().databaseSchema;
  },
  get pgPoolMax() {
    return getDbEnv().pgPoolMax;
  },
  get pgPoolConnectionTimeoutMs() {
    return getDbEnv().pgPoolConnectionTimeoutMs;
  },
  get pgPoolIdleTimeoutMs() {
    return getDbEnv().pgPoolIdleTimeoutMs;
  },
};
