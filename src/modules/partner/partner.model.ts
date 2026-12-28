import { Schema, model } from "mongoose";

const businessSchema = new Schema(
  {
    managerId: { type: Schema.Types.ObjectId, required: true, unique: true },
    businessName: { type: String, required: true },
    description: { type: String, default: "" },
    phone: { type: String, default: "" },
    address: { type: String, default: "" },
    image: { type: String, default: "" },
  },
  { timestamps: true },
);

const applicationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    businessName: { type: String, required: true },
    description: { type: String, required: true },
    phone: { type: String, required: true },
    address: { type: String, required: true },
    status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending" },
  },
  { timestamps: true },
);

export const Business = model("Business", businessSchema);
export const Application = model("Application", applicationSchema);
