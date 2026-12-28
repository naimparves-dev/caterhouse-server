import "dotenv/config";

const get = (key: string, fallback = "") => process.env[key]?.trim() || fallback;

export const env = {
  port: Number(get("PORT", "5000")),
  mongoUri: get("MONGODB_URI"),
  dbName: get("DB_NAME", "caterpro"),
  clientUrl: get("CLIENT_URL", "http://localhost:3000").replace(/\/$/, ""),
  stripeSecret: get("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: get("STRIPE_WEBHOOK_SECRET"),
  stripeCurrency: get("STRIPE_CURRENCY", "bdt").toLowerCase(),
  geminiKey: get("GEMINI_API_KEY"),
  geminiModel: get("GEMINI_MODEL", "gemini-flash-latest"),
};
