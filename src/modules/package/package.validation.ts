import { z } from "zod";
import { FOOD_CATEGORIES } from "./package.model.js";

const menuItem = z.object({
  name: z.string().trim().min(2).max(80),
  image: z.union([z.url(), z.literal("")]).default(""),
  description: z.string().trim().min(3).max(250),
  foodCategory: z.enum(FOOD_CATEGORIES),
});

export const createPackageSchema = z.object({
  name: z.string().trim().min(3).max(90),
  description: z.string().trim().min(20).max(1000),
  category: z.string().regex(/^[a-f\d]{24}$/i, "Choose a category"),
  images: z.array(z.url()).min(1, "Add at least one image").max(6),
  pricePerPerson: z.number().int().min(50).max(100000),
  minGuests: z.number().int().min(1).max(5000),
  menuItems: z.array(menuItem).min(1, "Add at least one menu item").max(60),
  additionalInfo: z.string().max(1000).optional(),
  isAvailable: z.boolean().optional(),
});

export const updatePackageSchema = createPackageSchema.partial().extend({
  // admin only, stripped for managers in the service
  isVisible: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
});
