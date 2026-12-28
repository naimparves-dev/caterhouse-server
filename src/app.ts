import cors from "cors";
import express from "express";
import helmet from "helmet";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middlewares/error.js";
import { assistantRoutes } from "./modules/assistant/assistant.routes.js";
import { bookingRoutes } from "./modules/booking/booking.routes.js";
import { categoryRoutes } from "./modules/category/category.routes.js";
import { contactRoutes } from "./modules/contact/contact.routes.js";
import { notificationRoutes } from "./modules/notification/notification.routes.js";
import { packageRoutes } from "./modules/package/package.routes.js";
import { partnerRoutes } from "./modules/partner/partner.routes.js";
import { paymentRoutes, stripeWebhook } from "./modules/payment/payment.routes.js";
import { reviewRoutes } from "./modules/review/review.routes.js";
import { statsRoutes } from "./modules/stats/stats.routes.js";
import { userRoutes } from "./modules/user/user.routes.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: env.clientUrl }));

app.post("/api/payments/webhook", express.raw({ type: "application/json" }), stripeWebhook);
app.use(express.json({ limit: "200kb" }));

app.get("/", (_req, res) => {
  res.json({ success: true, message: "CaterPro API is running" });
});

app.use("/api", async (_req, _res, next) => {
  await connectDB();
  next();
});

app.use("/api/users", userRoutes);
app.use("/api/partners", partnerRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/packages", packageRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/contact", contactRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
