import config from "./app/config";
import { Server } from "http";
import app from "./app";
import prisma from "./app/utils/prisma";
import { seedPackages, seedReviews } from "./app/utils/seed";
import { seedSuperAdmin } from "./app/seed/createSuperAdmin";
import { seedDynamicEngine } from "./app/utils/seedDynamicEngine";
import { seedOperationsDemo } from "./app/utils/seedOperations";
import { startScheduledJobs } from "./app/jobs/scheduler";

let server: Server;

async function main() {
  try {
    if (config.run_seed) {
      // Seed packages
      await seedPackages();

      // Seed customer reviews
      await seedReviews();

      // Seed Super Admin
      await seedSuperAdmin();

      // Seed Dynamic Engine (Event Types, Services, Food, Assignments)
      await seedDynamicEngine();

      // Seed Operations ERP (Staff Roster, Assignments, Payroll/Benefits & Event Expenses)
      await seedOperationsDemo();
    }

    startScheduledJobs();

    server = app.listen(config.port, () => {
      console.log("Server running on port ", config.port);
    });
  } catch (error) {
    console.error("Critical error during server startup:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

const exitHandler = async () => {
  if (server) {
    server.close(async () => {
      console.log("Server closed");
      await prisma.$disconnect();
      process.exit(1);
    });
  } else {
    await prisma.$disconnect();
    process.exit(1);
  }
};

const gracefulShutdown = async (signal: string) => {
  console.log(`${signal} received. Closing HTTP server gracefully...`);
  if (server) {
    server.close(async () => {
      await prisma.$disconnect();
      console.log("HTTP server and Prisma connection closed.");
      process.exit(0);
    });
  } else {
    await prisma.$disconnect();
    process.exit(0);
  }
};

const unexpectedErrorHandler = (error: unknown) => {
  console.error("Unexpected error occurred:", error);
  void exitHandler();
};

process.on("uncaughtException", unexpectedErrorHandler);
process.on("unhandledRejection", unexpectedErrorHandler);
process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => void gracefulShutdown("SIGINT"));

main();
