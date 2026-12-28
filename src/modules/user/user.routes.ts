import { Router } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { AppError, escapeRegex, ok, pageMeta, pageParams, toId } from "../../utils/http.js";
import { Booking } from "../booking/booking.model.js";
import { Package } from "../package/package.model.js";
import { Business } from "../partner/partner.model.js";
import { ROLES, User } from "./user.model.js";

export const userRoutes = Router();
userRoutes.use(authenticate);

userRoutes.get("/me", async (req, res) => {
  ok(res, await User.findById(req.user.id).lean());
});

userRoutes.patch(
  "/me",
  validate(
    z.object({
      name: z.string().trim().min(2).max(60),
      image: z.union([z.url(), z.literal("")]).optional(),
      phone: z.string().trim().max(20).optional(),
      address: z.string().trim().max(200).optional(),
    }),
  ),
  async (req, res) => {
    ok(res, await User.findByIdAndUpdate(req.user.id, req.body, { returnDocument: "after" }), "Profile updated");
  },
);

userRoutes.use(authorize("admin"));

userRoutes.get("/", async (req, res) => {
  const { page, limit, skip } = pageParams(req.query);
  const filter: Record<string, unknown> = {};
  if (ROLES.includes(req.query.role as any)) filter.role = req.query.role;
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search)), "i");
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  ok(res, items, "OK", 200, pageMeta(page, limit, total));
});

/** Admin authorises an already registered account as manager (or admin) by email. */
userRoutes.post(
  "/authorize",
  validate(z.object({ email: z.email(), role: z.enum(["manager", "admin"]), businessName: z.string().trim().max(80).optional() })),
  async (req, res) => {
    const user = await User.findOne({ email: req.body.email.toLowerCase() });
    if (!user) throw new AppError(404, "No registered account uses that email. Ask them to sign up first.");
    if (String(user._id) === req.user.id) throw new AppError(400, "You cannot change your own role");
    user.role = req.body.role;
    user.status = "active";
    await user.save();
    if (user.role === "manager") {
      await Business.updateOne(
        { managerId: user._id },
        { $setOnInsert: { businessName: req.body.businessName || `${user.name}'s Kitchen` } },
        { upsert: true },
      );
    }
    ok(res, user, `${user.name} is now ${user.role}`);
  },
);

userRoutes.get("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const user = await User.findById(id).lean();
  if (!user) throw new AppError(404, "User not found");
  const isManager = user.role === "manager";
  const [business, packages, bookings] = await Promise.all([
    isManager ? Business.findOne({ managerId: id }).lean() : null,
    isManager ? Package.find({ managerId: id, isDeleted: false }).select("name pricePerPerson isVisible").lean() : [],
    Booking.find(isManager ? { managerId: id } : { customerId: id })
      .select("snapshot.name customerName eventDate totalAmount status paymentStatus")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);
  ok(res, { user, business, packages, bookings });
});

userRoutes.patch(
  "/:id",
  validate(z.object({ role: z.enum(ROLES).optional(), status: z.enum(["active", "inactive"]).optional() })),
  async (req, res) => {
    const id = toId(req.params.id);
    if (String(id) === req.user.id) throw new AppError(400, "You cannot change your own role or status");
    const user = await User.findByIdAndUpdate(id, req.body, { returnDocument: "after" });
    if (!user) throw new AppError(404, "User not found");
    if (req.body.role === "manager") {
      await Business.updateOne(
        { managerId: id },
        { $setOnInsert: { businessName: `${user.name}'s Kitchen` } },
        { upsert: true },
      );
    }
    ok(res, user, "Account updated");
  },
);
