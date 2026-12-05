import * as Sentry from "@sentry/react";
import { dropBreadcrumb, scrubEvent } from "./sentryScrubber";

export function initErrorTracking(
  dsn: string | undefined = import.meta.env.VITE_SENTRY_DSN,
): boolean {
  if (!dsn) return false;
  Sentry.init({
    dsn,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent"] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    beforeBreadcrumb: dropBreadcrumb,
    beforeSend: scrubEvent,
  });
  return true;
}
