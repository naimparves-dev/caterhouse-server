import type { Request } from "express";
import { AppError, escapeRegex, pageParams, toId } from "../../utils/http.js";
import { Category } from "../category/category.model.js";
import { Business } from "../partner/partner.model.js";
import { User } from "../user/user.model.js";
import { Package } from "./package.model.js";

const activeManagerIds = async () => (await User.find({ role: "manager", status: { $ne: "inactive" } }).distinct("_id"));

export const publicFilter = async () => ({
  isDeleted: false,
  isVisible: true,
  isAvailable: true,
  managerId: { $in: await activeManagerIds() },
});

/** Search, filter, sort and paginate entirely in MongoDB. */
export async function listPackages(query: Record<string, any>, base: Record<string, unknown>) {
  const { page, limit, skip } = pageParams(query, 9);
  const filter: Record<string, any> = { ...base };
  if (query.search) filter.name = new RegExp(escapeRegex(String(query.search)), "i");
  if (query.category) filter.category = toId(query.category);
  const price: Record<string, number> = {};
  if (Number(query.minPrice) > 0) price.$gte = Number(query.minPrice);
  if (Number(query.maxPrice) > 0) price.$lte = Number(query.maxPrice);
  if (Object.keys(price).length) filter.pricePerPerson = price;

  const sorts: Record<string, Record<string, 1 | -1>> = {
    price_asc: { pricePerPerson: 1, _id: 1 },
    price_desc: { pricePerPerson: -1, _id: 1 },
    featured: { isFeatured: -1, createdAt: -1 },
    newest: { createdAt: -1 },
  };

  const [items, total] = await Promise.all([
    Package.find(filter).populate("category", "name").sort(sorts[query.sort] ?? sorts.newest).skip(skip).limit(limit).lean(),
    Package.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

export async function getPublicPackage(id: string) {
  const pkg = await Package.findOne({ _id: toId(id), ...(await publicFilter()) })
    .populate("category", "name")
    .lean();
  if (!pkg) throw new AppError(404, "This package is not available");
  const business = await Business.findOne({ managerId: pkg.managerId }).lean();
  return { ...pkg, business };
}

/** Managers only ever reach their own packages; admins reach all. */
export async function findOwned(id: string, user: Request["user"]) {
  const filter: Record<string, unknown> = { _id: toId(id), isDeleted: false };
  if (user.role === "manager") filter.managerId = user.id;
  const pkg = await Package.findOne(filter).populate("category", "name");
  if (!pkg) throw new AppError(404, "Package not found");
  return pkg;
}

export async function assertCategory(id?: string) {
  if (id && !(await Category.exists({ _id: toId(id) }))) throw new AppError(400, "Category does not exist");
}
