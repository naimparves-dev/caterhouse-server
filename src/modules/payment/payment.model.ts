import { Schema, model } from "mongoose";

const transactionSchema = new Schema(
  {
    transactionId: { type: String, required: true, unique: true },
    bookingId: { type: Schema.Types.ObjectId, required: true },
    customerId: { type: Schema.Types.ObjectId, required: true, index: true },
    managerId: { type: Schema.Types.ObjectId, required: true, index: true },
    customerName: String,
    packageName: String,
    amount: { type: Number, required: true },
    currency: { type: String, required: true },
    method: { type: String, default: "Stripe" },
    status: { type: String, enum: ["Pending", "Paid", "Failed", "Refunded"], default: "Pending" },
    stripeSessionId: { type: String, index: true },
    stripePaymentIntent: String,
    paidAt: Date,
  },
  { timestamps: true },
);

// The database itself allows one open attempt and one successful payment per booking
transactionSchema.index({ bookingId: 1 }, { unique: true, partialFilterExpression: { status: "Pending" }, name: "one_pending" });
transactionSchema.index({ bookingId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: "Paid" }, name: "one_paid" });

export const Transaction = model("Transaction", transactionSchema);
