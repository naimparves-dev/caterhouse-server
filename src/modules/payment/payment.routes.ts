import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { connectDB } from "../../config/db.js";
import { env } from "../../config/env.js";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { AppError, ok, pageMeta, pageParams } from "../../utils/http.js";
import { Transaction } from "./payment.model.js";
import * as service from "./payment.service.js";

/** Mounted before express.json() because Stripe signs the raw body. */
export const stripeWebhook: RequestHandler = async (req, res) => {
  let event: any;
  try {
    event = service.stripe().webhooks.constructEvent(req.body, String(req.headers["stripe-signature"]), env.stripeWebhookSecret);
  } catch {
    res.status(400).json({ success: false, message: "Invalid signature" });
    return;
  }
  if (event.type.startsWith("checkout.session.")) {
    await connectDB();
    await service.settle(event.data.object);
  }
  res.json({ received: true });
};

export const paymentRoutes = Router();
paymentRoutes.use(authenticate);

paymentRoutes.post("/checkout", authorize("customer"), validate(z.object({ bookingId: z.string() })), async (req, res) => {
  ok(res, await service.createCheckout(req.body.bookingId, req.user.id), "Redirecting to Stripe");
});

paymentRoutes.post("/verify", authorize("customer"), validate(z.object({ sessionId: z.string().startsWith("cs_") })), async (req, res) => {
  const owned = await Transaction.exists({ stripeSessionId: req.body.sessionId, customerId: req.user.id });
  if (!owned) throw new AppError(404, "Payment not found");
  const session = await service.stripe().checkout.sessions.retrieve(req.body.sessionId);
  ok(res, await service.settle(session));
});

paymentRoutes.get("/", async (req, res) => {
  const { page, limit, skip } = pageParams(req.query);
  const filter: Record<string, unknown> = {};
  if (req.user.role === "customer") filter.customerId = req.user.id;
  if (req.user.role === "manager") filter.managerId = req.user.id;
  if (["Pending", "Paid", "Failed", "Refunded"].includes(String(req.query.status))) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    Transaction.aggregate([
      { $match: Transaction.find(filter).cast() },
      { $sort: { createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $lookup: { from: "businesses", localField: "managerId", foreignField: "managerId", as: "business" } },
      { $addFields: { businessName: { $first: "$business.businessName" } } },
      { $project: { business: 0 } },
    ]),
    Transaction.countDocuments(filter),
  ]);
  ok(res, items, "OK", 200, pageMeta(page, limit, total));
});

paymentRoutes.post("/:id/refund", authorize("admin"), async (req, res) => {
  ok(res, await service.refund(String(req.params.id)), "Payment refunded");
});
