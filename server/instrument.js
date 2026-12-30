import "./utils/loadServerEnv.js";

const noopSentry = {
  init: () => {},
  setupExpressErrorHandler: () => {},
  captureException: () => {},
  captureMessage: () => {},
};

let Sentry = noopSentry;
try {
  const mod = await import("@sentry/node");
  if (mod) {
    Sentry = mod;
  }
} catch (err) {
  console.warn("[instrument] @sentry/node not installed; continuing without Sentry:", err.code || err.message);
}

const dsn = process.env.SENTRY_DSN;
const isProd = String(process.env.NODE_ENV || "").toLowerCase() === "production";

if (dsn && typeof Sentry.init === "function") {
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
