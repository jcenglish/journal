import type { ErrorEvent } from "@sentry/react";

const REDACTED_MESSAGE = "[message removed]";
const ALLOWED_HEADERS = new Set(["user-agent"]);
const ID_SEGMENT =
  /(?<=\/)(?:\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=\/|$)/gi;

export function normalizeIds(url: string): string {
  return url.replace(ID_SEGMENT, ":id");
}

function stripQueryAndHash(url: string): string {
  return url.split(/[?#]/)[0];
}

function scrubUrl(url: string): string {
  return normalizeIds(stripQueryAndHash(url));
}

export const dropBreadcrumb = (): null => null;

// Exception messages are replaced because a thrown error can embed whatever was
// being processed, including decrypted entry text; type and stack trace are
// enough to group and locate the bug.
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  delete event.extra;
  delete event.breadcrumbs;
  delete event.message;
  delete event.logentry;

  for (const exception of event.exception?.values ?? []) {
    if (exception.value !== undefined) exception.value = REDACTED_MESSAGE;
  }

  if (event.transaction) event.transaction = scrubUrl(event.transaction);

  if (event.request) {
    const { headers } = event.request;
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    if (event.request.url) event.request.url = scrubUrl(event.request.url);
    if (headers) {
      event.request.headers = Object.fromEntries(
        Object.entries(headers).filter(([name]) =>
          ALLOWED_HEADERS.has(name.toLowerCase()),
        ),
      );
    }
  }

  return event;
}
