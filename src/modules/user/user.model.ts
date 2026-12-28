import { Schema, model } from "mongoose";

export const ROLES = ["customer", "manager", "admin"] as const;
export type Role = (typeof ROLES)[number];

// Same collection Better Auth writes to
const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    image: String,
    emailVerified: { type: Boolean, default: false },
    phone: String,
    address: String,
    role: { type: String, enum: ROLES, default: "customer" },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
  },
  { collection: "user", timestamps: true },
);

export const User = model("User", userSchema);
