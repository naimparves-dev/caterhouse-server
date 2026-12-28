# CaterPro API

Backend of CaterPro, a catering service management platform where customers book catering packages and pay after the service is completed.

**Live URL:** _add after deployment_

## Key features
- Module based Express 5 API in TypeScript
- Verifies Better Auth JWTs with the JWKS published by the web app, then applies role based access (admin, manager, customer)
- Ownership checks on packages, bookings and payments
- Server side booking totals and a guarded status workflow
- Stripe Checkout with server verification, signed webhook, refunds and duplicate payment protection
- MongoDB aggregation pipelines for dashboard analytics
- Gemini powered assistant that recommends only real packages

## npm packages
express, mongoose, jose, zod, stripe, better-auth (seed password hashing), cors, helmet, express-rate-limit, dotenv. Dev: typescript, tsx, @types/*

## Run locally
```bash
npm install
cp .env.example .env    # fill in the values
npm run seed            # demo admin, manager, customer, categories, packages
npm run dev             # http://localhost:5000
```
Start the web app too: the API reads its public keys from `CLIENT_URL/api/auth/jwks`.

Stripe webhook for local testing:
```bash
stripe listen --forward-to localhost:5000/api/payments/webhook
```

## Deploy (Vercel)
1. Import the repository and add every variable from `.env.example` (seed variables are not needed there).
2. Set `CLIENT_URL` to the deployed web app URL, without a trailing slash.
3. In Stripe add the webhook `https://<api-domain>/api/payments/webhook` with events `checkout.session.completed` and `checkout.session.expired`, then copy its secret to `STRIPE_WEBHOOK_SECRET`.
4. In MongoDB Atlas allow network access for the deployment.

## Structure
```
src/
  config/        env, database
  middlewares/   auth, validate, error
  modules/       user, partner, category, package, booking, payment,
                 review, notification, stats, assistant, contact
  scripts/       seed
```

## Smoke test
`npx tsx test/smoke.ts` checks auth, roles and payment guards without a database.
