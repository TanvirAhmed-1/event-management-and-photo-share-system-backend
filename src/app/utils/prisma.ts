import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  transactionOptions: {
    maxWait: 15000, // 15s wait for connection pool under load
    timeout: 30000, // 30s interactive transaction timeout for cloud PostgreSQL latency
  },
});

export default prisma;
