import { Router } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { AppError, ok, toId } from "../../utils/http.js";
import { Package } from "../package/package.model.js";
import { Category } from "./category.model.js";

const schema = z.object({
  name: z.string().trim().min(3).max(60),
  description: z.string().trim().min(10).max(300),
  image: z.url(),
});

export const categoryRoutes = Router();

categoryRoutes.get("/", async (_req, res) => {
  ok(res, await Category.find().sort({ name: 1 }).lean());
});

const admin = [authenticate, authorize("admin")];

categoryRoutes.post("/", ...admin, validate(schema), async (req, res) => {
  ok(res, await Category.create(req.body), "Category created", 201);
});

categoryRoutes.patch("/:id", ...admin, validate(schema.partial()), async (req, res) => {
  const doc = await Category.findByIdAndUpdate(toId(req.params.id), req.body, { returnDocument: "after" });
  if (!doc) throw new AppError(404, "Category not found");
  ok(res, doc, "Category updated");
});

categoryRoutes.delete("/:id", ...admin, async (req, res) => {
  const id = toId(req.params.id);
  if (await Package.exists({ category: id, isDeleted: false }))
    throw new AppError(409, "Packages are using this category. Move or remove them first.");
  await Category.findByIdAndDelete(id);
  ok(res, null, "Category deleted");
});
