import type { Response } from "express";
import mongoose from "mongoose";

export class AppError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const ok = (res: Response, data: unknown, message = "OK", status = 200, meta?: object) =>
  res.status(status).json({ success: true, message, data, meta });

export const toId = (value: unknown) => {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) throw new AppError(400, "Invalid id");
  return new mongoose.Types.ObjectId(value);
};

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function pageParams(query: Record<string, any>, fallback = 10) {
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const limit = Math.min(50, Math.max(1, Math.floor(Number(query.limit)) || fallback));
  return { page, limit, skip: (page - 1) * limit };
}

export const pageMeta = (page: number, limit: number, total: number) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});
