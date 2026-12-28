import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { Schema, model } from "mongoose";
import { z } from "zod";
import { validate } from "../../middlewares/validate.js";
import { ok } from "../../utils/http.js";

const Message = model("Message", new Schema({ name: String, email: String, message: String }, { timestamps: true }));

export const contactRoutes = Router();

contactRoutes.post(
  "/",
  rateLimit({ windowMs: 60_000, limit: 5 }),
  validate(z.object({ name: z.string().trim().min(2).max(60), email: z.email(), message: z.string().trim().min(10).max(1000) })),
  async (req, res) => {
    await Message.create(req.body);
    ok(res, null, "Message sent. We reply within one working day.", 201);
  },
);
