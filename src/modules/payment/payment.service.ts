import { randomBytes } from "node:crypto";
import Stripe from "stripe";
import { env } from "../../config/env.js";
import { AppError, toId } from "../../utils/http.js";
import { Booking } from "../booking/booking.model.js";
import { notify } from "../notification/notification.model.js";
import { Transaction } from "./payment.model.js";

let client: InstanceType<typeof Stripe> | null = null;
export function stripe() {
  if (!env.stripeSecret) throw new AppError(503, "Online payment is not configured yet");
  return (client ??= new Stripe(env.stripeSecret));
}

export async function createCheckout(bookingId: string, customerId: string) {
  const booking = await Booking.findOne({ _id: toId(bookingId), customerId });
  if (!booking) throw new AppError(404, "Booking not found");
  if (booking.status !== "Completed") throw new AppError(409, "Payment opens after the event is marked Completed");
  if (booking.paymentStatus !== "Unpaid") throw new AppError(409, `This booking is already ${booking.paymentStatus}`);

  // Reuse an open session instead of creating a second one
  const open = await Transaction.findOne({ bookingId: booking._id, status: "Pending" });
  if (open) {
    if (open.stripeSessionId) {
      const session = await stripe().checkout.sessions.retrieve(open.stripeSessionId);
      if (session.status === "open") return { url: session.url };
      if (session.payment_status === "paid") {
        await settle(session);
        throw new AppError(409, "This booking is already paid");
      }
    } else if (Date.now() - open.createdAt.getTime() < 60_000) {
      throw new AppError(409, "A payment is already starting, try again in a minute");
    }
    open.status = "Failed";
    await open.save();
  }

  const txn = await Transaction.create({
    transactionId: `CP-${Date.now().toString(36).toUpperCase()}-${randomBytes(4).toString("hex").toUpperCase()}`,
    bookingId: booking._id,
    customerId: booking.customerId,
    managerId: booking.managerId,
    customerName: booking.customerName,
    packageName: booking.snapshot?.name,
    amount: booking.totalAmount,
    currency: env.stripeCurrency,
  });

  try {
    const back = `${env.clientUrl}/dashboard/customer/bookings/${booking.id}`;
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      customer_email: booking.customerEmail ?? undefined,
      client_reference_id: txn.transactionId,
      metadata: { bookingId: booking.id, transactionId: txn.transactionId },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: env.stripeCurrency,
            unit_amount: Math.round(booking.totalAmount * 100),
            product_data: { name: `${booking.snapshot?.name} (${booking.guests} guests)` },
          },
        },
      ],
      success_url: `${env.clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&booking=${booking.id}`,
      cancel_url: `${back}?payment=cancelled`,
    });
    txn.stripeSessionId = session.id;
    await txn.save();
    return { url: session.url };
  } catch (err: any) {
    txn.status = "Failed";
    await txn.save();
    console.error("Stripe checkout failed:", err.message);
    throw new AppError(502, "Could not start the payment. Please try again.");
  }
}

/** Marks a booking Paid only from a session fetched from or signed by Stripe. Safe to run twice. */
export async function settle(session: any) {
  const txn = await Transaction.findOne({ stripeSessionId: session.id });
  if (!txn) throw new AppError(404, "Transaction not found");
  if (txn.status === "Paid" || txn.status === "Refunded") return txn;

  if (session.payment_status !== "paid") {
    if (session.status === "expired") {
      txn.status = "Failed";
      await txn.save();
    }
    return txn;
  }
  if (session.amount_total !== Math.round(txn.amount * 100) || session.currency !== txn.currency) {
    throw new AppError(400, "Payment amount does not match the booking");
  }

  const paid = await Transaction.findOneAndUpdate(
    { _id: txn._id, status: { $in: ["Pending", "Failed"] } },
    { status: "Paid", paidAt: new Date(), stripePaymentIntent: String(session.payment_intent) },
    { returnDocument: "after" },
  );
  if (!paid) return (await Transaction.findById(txn._id))!;

  await Booking.updateOne({ _id: paid.bookingId }, { paymentStatus: "Paid" });
  await notify(paid.customerId, "Payment successful", `We received ${paid.amount} BDT for ${paid.packageName}.`, `/dashboard/customer/bookings/${paid.bookingId}`);
  await notify(paid.managerId, "Payment received", `${paid.customerName} paid ${paid.amount} BDT.`, "/dashboard/manager/payments");
  return paid;
}

export async function refund(id: string) {
  const txn = await Transaction.findOne({ _id: toId(id), status: "Paid" });
  if (!txn?.stripePaymentIntent) throw new AppError(404, "Only successful payments can be refunded");
  await stripe().refunds.create(
    { payment_intent: txn.stripePaymentIntent },
    { idempotencyKey: `refund-${txn.transactionId}` },
  );
  txn.status = "Refunded";
  await txn.save();
  await Booking.updateOne({ _id: txn.bookingId }, { paymentStatus: "Refunded" });
  await notify(txn.customerId, "Payment refunded", `${txn.amount} BDT for ${txn.packageName} was refunded.`);
  return txn;
}
