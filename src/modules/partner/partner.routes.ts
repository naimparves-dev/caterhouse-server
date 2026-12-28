import { Router } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { AppError, ok, toId } from "../../utils/http.js";
import { notify } from "../notification/notification.model.js";
import { User } from "../user/user.model.js";
import { Application, Business } from "./partner.model.js";

const businessSchema = z.object({
  businessName: z.string().trim().min(3).max(80),
  description: z.string().trim().min(20).max(800),
  phone: z.string().trim().min(8).max(20),
  address: z.string().trim().min(5).max(200),
  image: z.union([z.url(), z.literal("")]).optional(),
});

export const partnerRoutes = Router();
partnerRoutes.use(authenticate);

partnerRoutes.get("/application", async (req, res) => {
  ok(res, await Application.findOne({ userId: req.user.id }).lean());
});

partnerRoutes.post("/application", authorize("customer"), validate(businessSchema), async (req, res) => {
  const current = await Application.findOne({ userId: req.user.id });
  if (current?.status === "Pending") throw new AppError(409, "Your application is already under review");
  const doc = await Application.findOneAndUpdate(
    { userId: req.user.id },
    { ...req.body, status: "Pending" },
    { upsert: true, returnDocument: "after" },
  );
  ok(res, doc, "Application submitted", 201);
});

partnerRoutes.get("/business", authorize("manager"), async (req, res) => {
  ok(res, await Business.findOne({ managerId: req.user.id }).lean());
});

partnerRoutes.put("/business", authorize("manager"), validate(businessSchema), async (req, res) => {
  const doc = await Business.findOneAndUpdate({ managerId: req.user.id }, req.body, {
    upsert: true,
    returnDocument: "after",
  });
  ok(res, doc, "Business profile saved");
});

partnerRoutes.get("/applications", authorize("admin"), async (_req, res) => {
  const items = await Application.aggregate([
    { $match: { status: "Pending" } },
    { $lookup: { from: "user", localField: "userId", foreignField: "_id", as: "user" } },
    { $unwind: "$user" },
    { $project: { businessName: 1, description: 1, phone: 1, address: 1, createdAt: 1, "user.name": 1, "user.email": 1 } },
    { $sort: { createdAt: 1 } },
  ]);
  ok(res, items);
});

partnerRoutes.patch(
  "/applications/:id",
  authorize("admin"),
  validate(z.object({ decision: z.enum(["Approved", "Rejected"]) })),
  async (req, res) => {
    const app = await Application.findOne({ _id: toId(req.params.id), status: "Pending" });
    if (!app) throw new AppError(404, "Pending application not found");
    app.status = req.body.decision;
    await app.save();
    if (app.status === "Approved") {
      await User.findByIdAndUpdate(app.userId, { role: "manager", status: "active" });
      const { businessName, description, phone, address } = app;
      await Business.updateOne(
        { managerId: app.userId },
        { businessName, description, phone, address },
        { upsert: true },
      );
    }
    await notify(app.userId, `Partner application ${app.status.toLowerCase()}`, `${app.businessName} was ${app.status.toLowerCase()}.`, "/dashboard");
    ok(res, app, `Application ${app.status.toLowerCase()}`);
  },
);
