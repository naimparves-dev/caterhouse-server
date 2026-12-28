import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../utils/http.js";

/** Replaces req.body with the parsed value, which drops unknown keys such as totalAmount or role. */
export const validate =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new AppError(400, `${issue.path.join(".") || "body"}: ${issue.message}`);
    }
    req.body = result.data;
    next();
  };
