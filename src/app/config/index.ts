import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(process.cwd(), ".env") });

const isProd = process.env.NODE_ENV === "production";
const runSeed = isProd
  ? process.env.RUN_SEED === "true"
  : process.env.RUN_SEED !== "false";

if (isProd && !process.env.JWT_SECRET) {
  throw new Error("FATAL: JWT_SECRET environment variable must be set in production!");
}

if (isProd && !process.env.JWT_REFRESH_SECRET) {
  throw new Error("FATAL: JWT_REFRESH_SECRET environment variable must be set in production!");
}

if (isProd && runSeed && !process.env.SUPER_ADMIN_PASSWORD) {
  throw new Error(
    "FATAL: SUPER_ADMIN_PASSWORD must be set when RUN_SEED=true in production!"
  );
}

export default {
  env: process.env.NODE_ENV || "development",
  port: process.env.PORT || 5000,
  client_url: process.env.CLIENT_URL || "http://localhost:3000",
  run_seed: runSeed,
  bcrypt_salt_rounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 12,
  jwt: {
    secret: process.env.JWT_SECRET || "super-secret-wedding-ai-photo-finder-key-2026",
    expires_in: process.env.JWT_EXPIRES_IN || (isProd ? "1h" : "7d"),
  },
  cloudinary: {
    cloud_name: process.env.CLOUDINARY_NAME || "",
    api_key: process.env.CLOUDINARY_API_KEY || "",
    api_secret: process.env.CLOUDINARY_SECRET || "",
  },
  ai_service_url: process.env.AI_SERVICE_URL || "http://127.0.0.1:8000",
  allow_ai_demo_fallback:
    process.env.ALLOW_AI_DEMO_FALLBACK === "true" && !isProd,
  allow_bkash_simulator:
    process.env.ALLOW_BKASH_SIMULATOR === "true" || !isProd,
  bkash: {
    mode: process.env.BKASH_MODE || "sandbox_simulator", // sandbox_live | sandbox_simulator
    base_url: process.env.BKASH_BASE_URL || "https://tokenized.sandbox.bka.sh/v1.2.0-beta",
    app_key: process.env.BKASH_APP_KEY || "",
    app_secret: process.env.BKASH_APP_SECRET || "",
    username: process.env.BKASH_USERNAME || "",
    password: process.env.BKASH_PASSWORD || "",
    callback_url:
      process.env.BKASH_CALLBACK_URL || "http://localhost:5000/api/payments/bkash/callback",
  },
  super_admin: {
    email: process.env.SUPER_ADMIN_EMAIL || "superadmin@weddingai.com",
    password: process.env.SUPER_ADMIN_PASSWORD || "superadmin12345",
    phone: process.env.SUPER_ADMIN_PHONE || "01700000000",
  },
};
