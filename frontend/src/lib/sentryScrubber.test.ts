import type { ErrorEvent } from "@sentry/react";
import { describe, expect, it } from "vitest";
import { dropBreadcrumb, normalizeIds, scrubEvent } from "./sentryScrubber";

const MARKER = "PLAINTEXT-MARKER-123";
const UUID = "3f2b8c1e-9a4d-4e7b-8c55-0d1f2a3b4c5d";

function buildEvent(overrides: Partial<ErrorEvent> = {}): ErrorEvent {
  return {
    type: undefined,
    exception: {
      values: [{ type: "Error", value: `boom ${MARKER}` }],
    },
    message: `captured ${MARKER}`,
    logentry: { message: MARKER },
    user: { id: "1", email: "a@example.com" },
    extra: { note: MARKER },
    breadcrumbs: [{ message: MARKER }],
    transaction: "/journals/7/entries/42",
    request: {
      url: `https://app.example.com/journals/7/entries/${UUID}?q=${MARKER}#${MARKER}`,
      query_string: `q=${MARKER}`,
      data: { content: MARKER },
      cookies: { session: MARKER },
      headers: {
        "User-Agent": "test-agent",
        Referer: `https://app.example.com/journals/7?q=${MARKER}`,
        Cookie: MARKER,
      },
    },
    ...overrides,
  };
}

describe("scrubEvent", () => {
  it("removes request data, cookies, user, extra and breadcrumbs", () => {
    const scrubbed = scrubEvent(buildEvent());

    expect(scrubbed.request?.data).toBeUndefined();
    expect(scrubbed.request?.cookies).toBeUndefined();
    expect(scrubbed.user).toBeUndefined();
    expect(scrubbed.extra).toBeUndefined();
    expect(scrubbed.breadcrumbs).toBeUndefined();
  });

  it("replaces exception messages and drops free-text messages", () => {
    const scrubbed = scrubEvent(buildEvent());

    expect(scrubbed.exception?.values?.[0]).toMatchObject({
      type: "Error",
      value: "[message removed]",
    });
    expect(scrubbed.message).toBeUndefined();
    expect(scrubbed.logentry).toBeUndefined();
  });

  it("replaces numeric and UUID path segments and drops query and hash", () => {
    const scrubbed = scrubEvent(buildEvent());

    expect(scrubbed.request?.url).toBe(
      "https://app.example.com/journals/:id/entries/:id",
    );
    expect(scrubbed.request?.query_string).toBeUndefined();
    expect(scrubbed.transaction).toBe("/journals/:id/entries/:id");
  });

  it("keeps only allowlisted headers", () => {
    expect(scrubEvent(buildEvent()).request?.headers).toEqual({
      "User-Agent": "test-agent",
    });
  });

  it("leaves no trace of the marker anywhere in the event", () => {
    expect(JSON.stringify(scrubEvent(buildEvent()))).not.toContain(MARKER);
  });

  it("handles an event with no request, transaction or exception", () => {
    expect(() => scrubEvent({ type: undefined })).not.toThrow();
  });

  it("handles a request with no url or headers", () => {
    const scrubbed = scrubEvent({ type: undefined, request: {} });

    expect(scrubbed.request).toEqual({});
  });
});

describe("normalizeIds", () => {
  it("replaces ids at any depth, including a trailing one", () => {
    expect(normalizeIds("/entries/123")).toBe("/entries/:id");
    expect(normalizeIds(`/journals/9/entries/${UUID}`)).toBe(
      "/journals/:id/entries/:id",
    );
  });

  it("leaves segments that merely contain digits or are literal", () => {
    expect(normalizeIds("/entries/new")).toBe("/entries/new");
    expect(normalizeIds("/journals/2024-notes")).toBe("/journals/2024-notes");
    expect(normalizeIds("/v2/entries")).toBe("/v2/entries");
  });
});

describe("dropBreadcrumb", () => {
  it("drops every breadcrumb", () => {
    expect(dropBreadcrumb()).toBeNull();
  });
});
