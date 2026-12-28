import { Router } from "express";
import { authenticate, authorize } from "../../middlewares/auth.js";
import { ok, toId } from "../../utils/http.js";
import { Booking } from "../booking/booking.model.js";
import { Package } from "../package/package.model.js";
import { Transaction } from "../payment/payment.model.js";
import { User } from "../user/user.model.js";

/** All dashboard numbers are computed by aggregation pipelines. */
async function bookingStats(match: Record<string, unknown>) {
  const [r] = await Booking.aggregate([
    { $match: match },
    {
      $facet: {
        total: [{ $count: "n" }],
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        popular: [
          { $match: { status: { $nin: ["Rejected", "Cancelled"] } } },
          { $group: { _id: "$packageId", name: { $last: "$snapshot.name" }, bookings: { $sum: 1 } } },
          { $sort: { bookings: -1 } },
          { $limit: 5 },
        ],
        awaiting: [
          { $match: { status: "Completed", paymentStatus: "Unpaid" } },
          { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } },
        ],
      },
    },
  ]);
  const count = (...s: string[]) => r.byStatus.reduce((n: number, x: any) => (s.includes(x._id) ? n + x.count : n), 0);
  return {
    totalBookings: r.total[0]?.n ?? 0,
    pending: count("Pending"),
    confirmed: count("Confirmed", "Preparation", "In Progress"),
    completed: count("Completed"),
    statusDistribution: r.byStatus.map((x: any) => ({ status: x._id, count: x.count })),
    popularPackages: r.popular,
    awaitingCount: r.awaiting[0]?.count ?? 0,
    awaitingAmount: r.awaiting[0]?.amount ?? 0,
  };
}

async function revenueStats(match: Record<string, unknown>) {
  const rows = await Transaction.aggregate([
    { $match: { ...match, status: "Paid" } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$paidAt", timezone: "Asia/Dhaka" } },
        revenue: { $sum: "$amount" },
        transactions: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  return {
    totalRevenue: rows.reduce((n, r) => n + r.revenue, 0),
    successfulTransactions: rows.reduce((n, r) => n + r.transactions, 0),
    monthlyRevenue: rows.slice(-12).map((r) => ({ month: r._id, revenue: r.revenue })),
  };
}

export const statsRoutes = Router();
statsRoutes.use(authenticate);

statsRoutes.get("/customer", authorize("customer"), async (req, res) => {
  const match = { customerId: toId(req.user.id) };
  const [bookings, revenue, recent] = await Promise.all([
    bookingStats(match),
    revenueStats(match),
    Booking.find(match).select("-snapshot.menuItems").sort({ createdAt: -1 }).limit(5).lean(),
  ]);
  ok(res, { ...bookings, ...revenue, recent });
});

statsRoutes.get("/manager", authorize("manager"), async (req, res) => {
  const match = { managerId: toId(req.user.id) };
  const [bookings, revenue, totalPackages] = await Promise.all([
    bookingStats(match),
    revenueStats(match),
    Package.countDocuments({ ...match, isDeleted: false }),
  ]);
  ok(res, { ...bookings, ...revenue, totalPackages });
});

statsRoutes.get("/admin", authorize("admin"), async (_req, res) => {
  const [bookings, revenue, roles, totalPackages, perManager] = await Promise.all([
    bookingStats({}),
    revenueStats({}),
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    Package.countDocuments({ isDeleted: false }),
    Booking.aggregate([
      { $group: { _id: "$managerId", bookings: { $sum: 1 } } },
      { $sort: { bookings: -1 } },
      { $limit: 8 },
      { $lookup: { from: "businesses", localField: "_id", foreignField: "managerId", as: "b" } },
      { $project: { bookings: 1, name: { $ifNull: [{ $first: "$b.businessName" }, "Unknown"] } } },
    ]),
  ]);
  const role = (name: string) => roles.find((r) => r._id === name)?.count ?? 0;
  ok(res, {
    ...bookings,
    ...revenue,
    totalPackages,
    perManager,
    totalCustomers: role("customer"),
    totalManagers: role("manager"),
  });
});
