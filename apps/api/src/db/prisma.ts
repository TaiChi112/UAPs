import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/prisma/client";

import { getDbEnv } from "./config";
import { getPgPool } from "./pool";

declare global {
  var __uapsPrismaClient__: PrismaClient | undefined;
}

let prismaInstance: PrismaClient | undefined = globalThis.__uapsPrismaClient__;

const createPrismaClient = () => {
  const env = getDbEnv();
  const adapter = new PrismaPg(getPgPool(), {
    schema: env.databaseSchema,
    disposeExternalPool: false,
  });

  return new PrismaClient({ adapter });
};

export const getPrisma = (): PrismaClient => {
  if (!prismaInstance) {
    prismaInstance = createPrismaClient();
    if (process.env.NODE_ENV !== "production") {
      globalThis.__uapsPrismaClient__ = prismaInstance;
    }
  }

  return prismaInstance;
};

export const disconnectPrisma = async () => {
  if (!prismaInstance) {
    return;
  }

  const client = prismaInstance;
  prismaInstance = undefined;
  globalThis.__uapsPrismaClient__ = undefined;
  await client.$disconnect();
};

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, property, receiver) {
    const client = getPrisma();
    const value: unknown = Reflect.get(client, property, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
