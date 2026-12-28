import mongoose from "mongoose";
import { env } from "./env.js";

let pending: Promise<typeof mongoose> | null = null;

/** Cached connection so serverless invocations reuse one pool. */
export function connectDB() {
  if (!env.mongoUri) throw new Error("MONGODB_URI is not set");
  pending ??= mongoose.connect(env.mongoUri, { dbName: env.dbName }).catch((err) => {
    pending = null;
    throw err;
  });
  return pending;
}
