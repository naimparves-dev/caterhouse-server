import { z } from "zod";

const DAY = 24 * 60 * 60 * 1000;
/** Today's calendar date in Bangladesh (UTC+6), as a UTC midnight timestamp. */
const today = () => Math.floor((Date.now() + 6 * 60 * 60 * 1000) / DAY) * DAY;

// totalAmount and price are intentionally absent: the server computes them
export const createBookingSchema = z.object({
  packageId: z.string().regex(/^[a-f\d]{24}$/i),
  eventType: z.string().trim().min(3).max(60),
  eventDate: z.iso
    .date()
    .transform((v) => new Date(v))
    .refine((d) => d.getTime() > today(), "Choose a future date")
    .refine((d) => d.getTime() < today() + 730 * DAY, "Choose a date within two years"),
  location: z.string().trim().min(5).max(200),
  guests: z.number().int().min(1).max(5000),
  contactPhone: z.string().trim().min(8).max(20),
  instructions: z.string().max(1000).optional(),
});

export const statusSchema = z.object({
  status: z.enum(["Confirmed", "Rejected", "Preparation", "In Progress", "Completed", "Cancelled"]),
});

export const issueSchema = z.object({ message: z.string().trim().min(10).max(600) });
export const resolveSchema = z.object({ resolution: z.string().trim().min(5).max(600) });
