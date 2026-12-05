import * as Sentry from "@sentry/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initErrorTracking } from "./errorTracking";

const DSN = "http://publickey@localhost:8000/1";

afterEach(async () => {
  vi.unstubAllEnvs();
  await Sentry.close();
});

describe("initErrorTracking", () => {
  it("does nothing without a DSN", () => {
    vi.stubEnv("VITE_SENTRY_DSN", "");
    expect(initErrorTracking(undefined)).toBe(false);
    expect(initErrorTracking("")).toBe(false);
    expect(Sentry.getClient()).toBeUndefined();
  });

  it("initializes without PII or breadcrumbs when a DSN is given", () => {
    expect(initErrorTracking(DSN)).toBe(true);

    const options = Sentry.getClient()?.getOptions();
    expect(options?.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    });
    expect(options?.beforeBreadcrumb).toBeTypeOf("function");
    expect(options?.beforeSend).toBeTypeOf("function");
  });
});
