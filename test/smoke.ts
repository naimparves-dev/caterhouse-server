/** Smoke test without a database: real Better Auth tokens, real Express app, stubbed models. */
import assert from "node:assert/strict";
import http from "node:http";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { toNodeHandler } from "better-auth/node";
import { jwt } from "better-auth/plugins";
import mongoose from "mongoose";
import Stripe from "stripe";

const AUTH = "http://localhost:4555";
Object.assign(process.env, { CLIENT_URL: AUTH, MONGODB_URI: "mongodb://stub", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test", VERCEL: "1" });

const store: Record<string, any[]> = { user: [], session: [], account: [], verification: [], jwks: [] };
const auth = betterAuth({
  baseURL: AUTH, secret: "test-secret-test-secret-test-secret-123",
  database: memoryAdapter(store),
  emailAndPassword: { enabled: true },
  user: { additionalFields: { role: { type: "string", defaultValue: "customer", input: false } } },
  plugins: [jwt({ jwt: { expirationTime: "15m" } })],
});
const authServer = http.createServer(toNodeHandler(auth)).listen(4555);

(mongoose as any).connect = async () => mongoose;
const { User } = await import("../src/modules/user/user.model.js");
const { Package } = await import("../src/modules/package/package.model.js");
const { Booking } = await import("../src/modules/booking/booking.model.js");
const { Transaction } = await import("../src/modules/payment/payment.model.js");
const { Notification } = await import("../src/modules/notification/notification.model.js");
const app = (await import("../src/app.js")).default;

let role = "customer", status = "active", created: any;
const chain = (v: any) => ({ lean: async () => v, populate: async () => v });
(User as any).findById = (id: string) => chain({ _id: id, name: "Test", email: "t@x.com", role, status });
(User as any).find = () => ({ distinct: async () => [] });
(Package as any).findOne = () => chain({ _id: "a".repeat(24), managerId: "b".repeat(24), name: "P", images: ["x"], pricePerPerson: 500, minGuests: 50, menuItems: [], category: { name: "C" } });
(Booking as any).create = async (d: any) => ((created = d), { ...d, id: "c".repeat(24) });
(Notification as any).create = async () => ({});

const api = app.listen(4556);
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`http://localhost:4556${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const check = (name: string) => console.log("PASS", name);

const bad = await fetch(`${AUTH}/api/auth/sign-up/email`, { method: "POST", headers: { "Content-Type": "application/json", origin: AUTH }, body: JSON.stringify({ name: "A", email: "a@x.com", password: "passw0rd1", role: "admin" }) });
assert.ok(!store.user.some((u) => u.role === "admin")); check(`sign up cannot set role (status ${bad.status})`);

const res = await fetch(`${AUTH}/api/auth/sign-up/email`, { method: "POST", headers: { "Content-Type": "application/json", origin: AUTH }, body: JSON.stringify({ name: "B", email: "b@x.com", password: "passw0rd1" }) });
const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const { token } = (await (await fetch(`${AUTH}/api/auth/token`, { headers: { cookie } })).json()) as any;
assert.ok(token); check("Better Auth issues a JWT");
const bearer = { Authorization: `Bearer ${token}` };

const booking = { packageId: "a".repeat(24), eventType: "Wedding", eventDate: new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10), location: "Dhanmondi, Dhaka", guests: 100, contactPhone: "01700000000", totalAmount: 1, status: "Confirmed", paymentStatus: "Paid" };

assert.equal((await post("/api/bookings", booking)).status, 401); check("no token is 401");
assert.equal((await post("/api/bookings", booking, { Authorization: `Bearer ${token.slice(0, -6)}AAAAAA` })).status, 401); check("tampered token is 401");

const good = await post("/api/bookings", booking, bearer);
assert.equal(good.status, 201, await good.clone().text());
assert.equal(created.totalAmount, 50000); assert.equal(created.status, undefined); assert.equal(created.paymentStatus, undefined);
check("JWT accepted; total is 500 x 100 and client totals/status are ignored");
assert.equal((await post("/api/bookings", { ...booking, guests: 10 }, bearer)).status, 400); check("below minimum guests rejected");
assert.equal((await post("/api/bookings", { ...booking, eventDate: "2020-01-01" }, bearer)).status, 400); check("past date rejected");
assert.equal((await post("/api/categories", {}, bearer)).status, 403); check("customer cannot use admin API");
role = "manager";
assert.equal((await post("/api/bookings", booking, bearer)).status, 403); check("manager cannot book");
assert.equal((await post("/api/payments/checkout", { bookingId: "c".repeat(24) }, bearer)).status, 403); check("manager cannot start payment");
status = "inactive";
assert.equal((await post("/api/bookings", booking, bearer)).status, 403); check("deactivated account blocked");

role = "customer"; status = "active";
(Booking as any).findOne = async () => ({ status: "Confirmed", paymentStatus: "Unpaid" });
assert.equal((await post("/api/payments/checkout", { bookingId: "c".repeat(24) }, bearer)).status, 409); check("cannot pay before Completed");
(Booking as any).findOne = async () => ({ status: "Completed", paymentStatus: "Paid" });
assert.equal((await post("/api/payments/checkout", { bookingId: "c".repeat(24) }, bearer)).status, 409); check("cannot pay twice");

assert.equal((await post("/api/payments/webhook", {}, { "stripe-signature": "bad" })).status, 400); check("forged webhook rejected");
const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_1", payment_status: "paid", amount_total: 100, currency: "bdt" } } });
const sig = new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload, secret: "whsec_test" });
(Transaction as any).findOne = async () => ({ status: "Pending", amount: 50000, currency: "bdt" });
const hook = await fetch("http://localhost:4556/api/payments/webhook", { method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": sig }, body: payload });
assert.equal(hook.status, 400); check("signed webhook with wrong amount rejected");

const cast = Transaction.find({ customerId: "d".repeat(24) }).cast() as any;
assert.ok(cast.customerId instanceof mongoose.Types.ObjectId); check("aggregation filter casts ids");
api.close(); authServer.close(); process.exit(0);
