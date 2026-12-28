import { Schema, model } from "mongoose";
import { menuItemSchema } from "../package/package.model.js";

export const BOOKING_STATUSES = ["Pending", "Confirmed", "Preparation", "In Progress", "Completed", "Rejected", "Cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const bookingSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, required: true, index: true },
    managerId: { type: Schema.Types.ObjectId, required: true, index: true },
    packageId: { type: Schema.Types.ObjectId, required: true },
    // Copy of the package at booking time, so later edits never change history
    snapshot: {
      name: String,
      image: String,
      categoryName: String,
      pricePerPerson: Number,
      menuItems: [menuItemSchema],
    },
    customerName: String,
    customerEmail: String,
    contactPhone: { type: String, required: true },
    eventType: { type: String, required: true },
    eventDate: { type: Date, required: true },
    location: { type: String, required: true },
    guests: { type: Number, required: true },
    instructions: { type: String, default: "" },
    totalAmount: { type: Number, required: true },
    status: { type: String, enum: BOOKING_STATUSES, default: "Pending" },
    paymentStatus: { type: String, enum: ["Unpaid", "Paid", "Refunded"], default: "Unpaid" },
    history: [{ _id: false, status: String, at: { type: Date, default: Date.now } }],
    issue: {
      message: String,
      state: { type: String, enum: ["Open", "Resolved"] },
      resolution: String,
    },
  },
  { timestamps: true },
);

export const Booking = model("Booking", bookingSchema);
