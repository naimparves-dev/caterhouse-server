import { Router } from "express";
import { authenticate } from "../../middlewares/auth.js";
import { ok } from "../../utils/http.js";
import { Notification } from "./notification.model.js";

export const notificationRoutes = Router();
notificationRoutes.use(authenticate);

notificationRoutes.get("/", async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(15).lean(),
    Notification.countDocuments({ userId: req.user.id, read: false }),
  ]);
  ok(res, { items, unread });
});

notificationRoutes.patch("/read-all", async (req, res) => {
  await Notification.updateMany({ userId: req.user.id, read: false }, { read: true });
  ok(res, null);
});
