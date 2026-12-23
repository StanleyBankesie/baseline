import React from "react";
import * as Sentry from "@sentry/react";
import {
  useLocation,
  useNavigationType,
  createRoutesFromChildren,
  matchRoutes,
} from "react-router-dom";

const dsn = import.meta.env.VITE_SENTRY_DSN;
const isProd = import.meta.env.PROD;

const tracePropagationTargets = [/^\//];
if (import.meta.env.VITE_API_URL) {
  tracePropagationTargets.push(import.meta.env.VITE_API_URL);
}

if (dsn) {
  Sentry.init({
    dsn,
    environment:
      import.meta.env.VITE_SENTRY_ENVIRONMENT ||
      import.meta.env.MODE ||
      "development",
    release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
    enableLogs: true,
    integrations: [
      Sentry.reactRouterV7BrowserTracingIntegration({
        useEffect: React.useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
      }),
      Sentry.replayIntegration(),
    ],
    // Sample 100% of traces locally for verification, 10% in production
    tracesSampleRate: isProd ? 0.1 : 1.0,
    tracePropagationTargets,
    // Capture replays for 10% of all sessions, plus 100% of sessions with an error
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
  });
}

export default Sentry;
