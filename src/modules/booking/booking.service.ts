import type { Request } from "express";
import { AppError, escapeRegex, pageParams, toId } from "../../utils/http.js";
import { notify } from "../notification/notification.model.js";
import { Package } from "../package/package.model.js";
import { publicFilter } from "../package/package.service.js";
import { Booking, BOOKING_STATUSES, type BookingStatus } from "./booking.model.js";

type Actor = Request["user"];

/** Ownership rule applied to every booking query. */
export function scope(user: Actor): Record<string, unknown> {
  if (user.role === "customer") return { customerId: toId(user.id) };
  if (user.role === "manager") return { managerId: toId(user.id) };
  return {};
}

export async function findScoped(id: string, user: Actor) {
  const booking = await Booking.findOne({ _id: toId(id), ...scope(user) });
  if (!booking) throw new AppError(404, "Booking not found");
  return booking;
}

export async function createBooking(input: any, user: Actor) {
  const pkg = await Package.findOne({ _id: toId(input.packageId), ...(await publicFilter()) }).populate<{
    category: { name: string };
  }>("category", "name");
  if (!pkg) throw new AppError(404, "This package is not available for booking");
  if (input.guests < pkg.minGuests) throw new AppError(400, `This package needs at least ${pkg.minGuests} guests`);

  const booking = await Booking.create({
    ...input,
    customerId: user.id,
    customerName: user.name,
    customerEmail: user.email,
    managerId: pkg.managerId,
    snapshot: {
      name: pkg.name,
      image: pkg.images[0],
      categoryName: pkg.category?.name,
      pricePerPerson: pkg.pricePerPerson,
      menuItems: pkg.menuItems,
    },
    totalAmount: pkg.pricePerPerson * input.guests,
    history: [{ status: "Pending" }],
  });
  await notify(pkg.managerId, "New booking request", `${user.name} requested ${pkg.name} for ${input.guests} guests.`, "/dashboard/manager/bookings");
  await notify(user.id, "Booking request sent", `Your request for ${pkg.name} is waiting for the caterer.`, `/dashboard/customer/bookings/${booking.id}`);
  return booking;
}

export async function listBookings(query: Record<string, any>, user: Actor) {
  const { page, limit, skip } = pageParams(query);
  const filter: Record<string, any> = scope(user);

  const statuses = String(query.status ?? "")
    .split(",")
    .filter((s) => (BOOKING_STATUSES as readonly string[]).includes(s));
  if (statuses.length) filter.status = { $in: statuses };
  if (["Unpaid", "Paid", "Refunded"].includes(query.payment)) filter.paymentStatus = query.payment;
  if (query.awaiting === "true") Object.assign(filter, { status: "Completed", paymentStatus: "Unpaid" });
  if (query.search) filter.customerName = new RegExp(escapeRegex(String(query.search)), "i");
  if (user.role === "admin" && query.manager) filter.managerId = toId(query.manager);
  if (query.date && !Number.isNaN(Date.parse(query.date))) filter.eventDate = new Date(String(query.date).slice(0, 10));

  const [items, total] = await Promise.all([
    Booking.find(filter).select("-snapshot.menuItems").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Booking.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

// Allowed transitions: current status -> next statuses a manager may set
const flow: Partial<Record<BookingStatus, BookingStatus[]>> = {
  Pending: ["Confirmed", "Rejected"],
  Confirmed: ["Preparation"],
  Preparation: ["In Progress"],
  "In Progress": ["Completed"],
};

export async function changeStatus(id: string, next: BookingStatus, user: Actor) {
  const booking = await findScoped(id, user);
  const current = booking.status as BookingStatus;

  const allowed =
    user.role === "customer"
      ? current === "Pending" && next === "Cancelled"
      : user.role === "manager"
        ? !!flow[current]?.includes(next)
        : // admin can only cancel fraudulent or inappropriate bookings that were never paid
          next === "Cancelled" && booking.paymentStatus === "Unpaid" && current !== "Cancelled";
  if (!allowed) throw new AppError(409, `A ${current} booking cannot be changed to ${next}`);

  // Guard on the old status so two simultaneous requests cannot both apply
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: current },
    { status: next, $push: { history: { status: next, at: new Date() } } },
    { returnDocument: "after" },
  );
  if (!updated) throw new AppError(409, "The booking changed, please refresh");

  const label = updated.snapshot?.name ?? "your booking";
  if (user.role !== "customer") {
    const message =
      next === "Completed"
        ? `${label} is completed. You can now pay ${updated.totalAmount} BDT.`
        : next === "Confirmed"
          ? `Your request for ${label} was accepted.`
          : `${label} is now ${next}.`;
    await notify(updated.customerId, `Booking ${next}`, message, `/dashboard/customer/bookings/${updated.id}`);
  }
  if (user.role !== "manager") {
    await notify(updated.managerId, `Booking ${next}`, `${updated.customerName}: ${label} is now ${next}.`, "/dashboard/manager/bookings");
  }
  return updated;
}
