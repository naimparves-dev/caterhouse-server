import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { AppError, ok, pageMeta } from "../../utils/http.js";
import { Business } from "../partner/partner.model.js";
import { Review } from "../review/review.model.js";
import * as service from "./booking.service.js";
import { createBookingSchema, issueSchema, resolveSchema, statusSchema } from "./booking.validation.js";

export const bookingRoutes = Router();
bookingRoutes.use(authenticate);

bookingRoutes.post("/", authorize("customer"), validate(createBookingSchema), async (req, res) => {
  ok(res, await service.createBooking(req.body, req.user), "Booking request submitted", 201);
});

bookingRoutes.get("/", async (req, res) => {
  const r = await service.listBookings(req.query, req.user);
  ok(res, r.items, "OK", 200, pageMeta(r.page, r.limit, r.total));
});

bookingRoutes.get("/:id", async (req, res) => {
  const booking = await service.findScoped(String(req.params.id), req.user);
  const [business, review] = await Promise.all([
    Business.findOne({ managerId: booking.managerId }).lean(),
    Review.findOne({ bookingId: booking._id }).lean(),
  ]);
  ok(res, { ...booking.toObject(), business, review });
});

bookingRoutes.patch("/:id/status", validate(statusSchema), async (req, res) => {
  ok(res, await service.changeStatus(String(req.params.id), req.body.status, req.user), `Booking ${req.body.status}`);
});

bookingRoutes.post("/:id/issue", authorize("customer", "manager"), validate(issueSchema), async (req, res) => {
  const booking = await service.findScoped(String(req.params.id), req.user);
  booking.issue = { message: `${req.user.role}: ${req.body.message}`, state: "Open", resolution: "" };
  await booking.save();
  ok(res, booking, "Issue reported to the admin");
});

bookingRoutes.patch("/:id/issue", authorize("admin"), validate(resolveSchema), async (req, res) => {
  const booking = await service.findScoped(String(req.params.id), req.user);
  if (!booking.issue?.message) throw new AppError(404, "No issue reported on this booking");
  booking.issue.state = "Resolved";
  booking.issue.resolution = req.body.resolution;
  await booking.save();
  ok(res, booking, "Issue resolved");
});
