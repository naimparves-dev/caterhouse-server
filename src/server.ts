import app from "./app.js";
import { env } from "./config/env.js";

// Vercel imports the default export; everywhere else we listen on a port
if (!process.env.VERCEL) {
  app.listen(env.port, () => console.log(`CaterPro API on http://localhost:${env.port}`));
}

export default app;
