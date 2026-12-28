import { Schema, model } from "mongoose";

export const FOOD_CATEGORIES = ["Appetizer", "Main Course", "Side", "Dessert", "Beverage"] as const;

export const menuItemSchema = new Schema({
  name: { type: String, required: true },
  image: { type: String, default: "" },
  description: { type: String, required: true },
  foodCategory: { type: String, enum: FOOD_CATEGORIES, required: true },
});

const packageSchema = new Schema(
  {
    managerId: { type: Schema.Types.ObjectId, required: true, index: true },
    category: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, required: true },
    images: { type: [String], required: true },
    pricePerPerson: { type: Number, required: true, min: 1, index: true },
    minGuests: { type: Number, required: true, min: 1 },
    menuItems: [menuItemSchema],
    additionalInfo: { type: String, default: "" },
    isAvailable: { type: Boolean, default: true },
    isVisible: { type: Boolean, default: true }, // controlled by admin
    isFeatured: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false }, // soft delete keeps booking history intact
  },
  { timestamps: true },
);

export const Package = model("Package", packageSchema);
