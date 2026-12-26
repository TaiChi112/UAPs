import { app } from "./src/app";
import { disconnectPrisma, endPgPool } from "./src/db/index";

const port = Number(process.env.PORT ?? 4000);

app.listen(port);

console.log(`[api] UAPS API running at http://localhost:${port}`);

let shuttingDown = false;

const shutdown = async (signal: NodeJS.Signals) => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`[api] Received ${signal}, shutting down gracefully...`);

  try {
    await app.stop();
  } catch (error) {
    console.error("[api] Error stopping HTTP server", error);
  }

  try {
    await disconnectPrisma();
  } catch (error) {
    console.error("[api] Error disconnecting Prisma client", error);
  }

  try {
    await endPgPool();
  } catch (error) {
    console.error("[api] Error closing PostgreSQL pool", error);
  }

  process.exit(0);
};

process.once("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.once("SIGINT", () => {
  void shutdown("SIGINT");
});
