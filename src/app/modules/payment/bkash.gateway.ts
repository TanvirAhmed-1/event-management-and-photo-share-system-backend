import axios from "axios";
import crypto from "crypto";
import config from "../../config";

let cachedToken: { token: string; expiresAt: number } | null = null;

export const isBkashSimulatorAllowed = (): boolean => {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_BKASH_SIMULATOR === "true"
  );
};

export const isLiveBkashSandboxConfigured = (): boolean => {
  return (
    config.bkash.mode === "sandbox_live" &&
    Boolean(config.bkash.app_key) &&
    Boolean(config.bkash.app_secret) &&
    Boolean(config.bkash.username) &&
    Boolean(config.bkash.password)
  );
};

export async function grantBkashToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.token;
  }

  const res = await axios.post(
    `${config.bkash.base_url}/tokenized/checkout/token/grant`,
    {
      app_key: config.bkash.app_key,
      app_secret: config.bkash.app_secret,
    },
    {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        username: config.bkash.username,
        password: config.bkash.password,
      },
      timeout: 15000,
    }
  );

  if (!res.data?.id_token) {
    throw new Error(res.data?.statusMessage || "Failed to obtain bKash sandbox token.");
  }

  cachedToken = {
    token: res.data.id_token,
    // Refresh after 50 minutes (bKash token TTL is 60 mins)
    expiresAt: Date.now() + 50 * 60 * 1000,
  };

  return res.data.id_token;
}

export async function createLiveBkashCheckout(params: {
  amount: number;
  invoiceNo: string;
  payerReference: string;
  callbackURL?: string;
}) {
  const idToken = await grantBkashToken();
  const res = await axios.post(
    `${config.bkash.base_url}/tokenized/checkout/create`,
    {
      mode: "0011",
      payerReference: params.payerReference,
      callbackURL: params.callbackURL || config.bkash.callback_url,
      amount: params.amount.toFixed(2),
      currency: "BDT",
      intent: "sale",
      merchantInvoiceNumber: params.invoiceNo,
    },
    {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: idToken,
        "X-APP-Key": config.bkash.app_key,
      },
      timeout: 15000,
    }
  );

  if (!res.data?.paymentID || !res.data?.bkashURL) {
    throw new Error(res.data?.statusMessage || "bKash create checkout failed.");
  }

  return {
    paymentID: String(res.data.paymentID),
    bkashURL: String(res.data.bkashURL),
    raw: res.data,
  };
}

export async function executeLiveBkashCheckout(paymentID: string) {
  const idToken = await grantBkashToken();
  const res = await axios.post(
    `${config.bkash.base_url}/tokenized/checkout/execute`,
    { paymentID },
    {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: idToken,
        "X-APP-Key": config.bkash.app_key,
      },
      timeout: 15000,
    }
  );

  return {
    trxID: String(res.data?.trxID || ""),
    customerMsisdn: String(res.data?.customerMsisdn || ""),
    amount: Number(res.data?.amount || 0),
    transactionStatus: String(res.data?.transactionStatus || res.data?.statusMessage || ""),
    statusCode: String(res.data?.statusCode || ""),
    raw: res.data,
  };
}

export function createSimulatorBkashCheckout(params: {
  paymentId: string;
  invoiceNo: string;
}) {
  const bkashPaymentId = `TR0011${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
  const query = new URLSearchParams({
    paymentId: params.paymentId,
    bkashPaymentId,
    invoiceNo: params.invoiceNo,
  });

  return {
    paymentID: bkashPaymentId,
    bkashURL: `/payment/bkash-sandbox?${query.toString()}`,
    raw: {
      mode: "sandbox_simulator",
      bkashPaymentId,
      invoiceNo: params.invoiceNo,
      createdAt: new Date().toISOString(),
    },
  };
}
