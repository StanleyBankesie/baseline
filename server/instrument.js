import "./utils/loadServerEnv.js";
import * as Sentry from "@sentry/node";

const dsn = process.env.SENTRY_DSN;
const isProd = String(process.env.NODE_ENV || "").toLowerCase() === "production";

if (dsn) {
  Sentry.init({
    dsn,
    environment:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    release: process.env.SENTRY_RELEASE || undefined,
    enableLogs: true,
    // Sample 100% of traces locally for verification, 10% in production
    tracesSampleRate: isProd ? 0.1 : 1.0,
    sendDefaultPii: true,
  });
}

export default Sentry;
