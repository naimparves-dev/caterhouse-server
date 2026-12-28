import { Router } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { AppError, ok, toId } from "../../utils/http.js";
import { Booking } from "../booking/booking.model.js";
import { Review } from "./review.model.js";

export const reviewRoutes = Router();

reviewRoutes.get("/", async (req, res) => {
  const filter = req.query.packageId ? { packageId: toId(req.query.packageId) } : { rating: { $gte: 4 } };
  ok(res, await Review.find(filter).select("-customerId -bookingId").sort({ createdAt: -1 }).limit(6).lean());
});

reviewRoutes.post(
  "/",
  authenticate,
  authorize("customer"),
  validate(z.object({ bookingId: z.string(), rating: z.number().int().min(1).max(5), comment: z.string().trim().min(10).max(500) })),
  async (req, res) => {
    const booking = await Booking.findOne({ _id: toId(req.body.bookingId), customerId: req.user.id, status: "Completed" });
    if (!booking) throw new AppError(403, "You can only review your own completed events");
    if (await Review.exists({ bookingId: booking._id })) throw new AppError(409, "You already reviewed this event");
    const review = await Review.create({
      bookingId: booking._id,
      packageId: booking.packageId,
      customerId: req.user.id,
      customerName: req.user.name,
      packageName: booking.snapshot?.name,
      rating: req.body.rating,
      comment: req.body.comment,
    });
    ok(res, review, "Thanks for your review", 201);
  },
);
