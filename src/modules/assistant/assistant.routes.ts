import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env.js";
import { validate } from "../../middlewares/validate.js";
import { AppError, ok } from "../../utils/http.js";
import { Package } from "../package/package.model.js";
import { publicFilter } from "../package/package.service.js";

const RULES = `You are CaterPro Assistant for a catering marketplace in Bangladesh.
Reply in the user's language (English, Bangla or Banglish), briefly and in plain text.
Only recommend packages from CATALOGUE. Never invent packages, prices, dishes or date availability.
Total = pricePerPerson x guests. Respect minGuests and the stated budget. If nothing fits, say so and name the closest option with the shortfall.
Booking: choose a package, send a request with date, location, guests and notes; the caterer accepts or rejects. There is no quotation, negotiation or advance.
Payment: the full amount is paid online by card through Stripe only after the caterer marks the event Completed. Pending requests can be cancelled by the customer.
Put the ids of packages you recommend in packageIds.`;

const FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

const schema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(1500) }))
    .min(1)
    .max(20),
});

export const assistantRoutes = Router();

assistantRoutes.post("/", rateLimit({ windowMs: 60_000, limit: 10 }), validate(schema), async (req, res) => {
  if (!env.geminiKey) throw new AppError(503, "The assistant is not configured yet");

  const packages = await Package.find(await publicFilter()).populate<{ category: { name: string } }>("category", "name").limit(80).lean();
  const catalogue = packages.map((p) => ({
    id: String(p._id),
    name: p.name,
    category: p.category?.name,
    pricePerPerson: p.pricePerPerson,
    minGuests: p.minGuests,
    menu: p.menuItems.map((m) => `${m.name} (${m.foodCategory})`),
    info: p.additionalInfo,
  }));

  const request = JSON.stringify({
      systemInstruction: { parts: [{ text: `${RULES}\n\nCATALOGUE:\n${JSON.stringify(catalogue)}` }] },
      contents: req.body.messages.map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.content }] })),
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: { reply: { type: "STRING" }, packageIds: { type: "ARRAY", items: { type: "STRING" } } },
          required: ["reply", "packageIds"],
        },
      },
    });

  // If one model is overloaded or slow, try the next one
  let response: Response | null = null;
  for (const model of new Set([env.geminiModel, ...FALLBACK_MODELS])) {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiKey },
      signal: AbortSignal.timeout(12_000),
      body: request,
    }).catch((e) => {
      console.error(`Gemini ${model} request failed:`, e.cause?.message ?? e.message);
      return null;
    });
    if (response?.ok) break;
    if (response) console.error(`Gemini ${model} error`, response.status, await response.text().catch(() => ""));
    // a bad key or bad request will fail on every model
    if (response && [400, 401, 403].includes(response.status)) break;
  }

  if (!response?.ok) {
    throw new AppError(response?.status === 429 ? 429 : 502, "The assistant is busy right now. Please try again shortly.");
  }

  let answer: { reply: string; packageIds?: string[] };
  try {
    const data: any = await response.json();
    answer = JSON.parse(data.candidates[0].content.parts.map((p: any) => p.text ?? "").join(""));
  } catch {
    throw new AppError(502, "The assistant could not answer that. Please rephrase.");
  }

  // Cards are built from database records, so shown prices are always real
  const suggestions = packages
    .filter((p) => answer.packageIds?.includes(String(p._id)))
    .slice(0, 3)
    .map((p) => ({ _id: p._id, name: p.name, pricePerPerson: p.pricePerPerson, minGuests: p.minGuests }));

  ok(res, { reply: answer.reply, suggestions });
});
