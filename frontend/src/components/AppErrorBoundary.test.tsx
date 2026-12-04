import * as Sentry from "@sentry/react";
import type { ErrorEvent } from "@sentry/react";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scrubEvent } from "../lib/sentryScrubber";
import { AppErrorBoundary } from "./AppErrorBoundary";

const MARKER = "PLAINTEXT-MARKER-123";

function Bomb(): never {
  throw new Error(`failed to render ${MARKER}`);
}

describe("AppErrorBoundary", () => {
  const sent: ErrorEvent[] = [];

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    Sentry.init({
      dsn: "http://publickey@localhost:8000/1",
      beforeSend: (event) => {
        sent.push(scrubEvent(event));
        return null;
      },
    });
  });

  afterEach(async () => {
    sent.length = 0;
    await Sentry.close();
    vi.restoreAllMocks();
  });

  it("renders children when nothing throws", () => {
    render(
      <AppErrorBoundary>
        <p>all good</p>
      </AppErrorBoundary>,
    );

    expect(screen.getByText("all good")).toBeInTheDocument();
  });

  it("shows a generic fallback that does not leak the error message", () => {
    render(
      <AppErrorBoundary>
        <Bomb />
      </AppErrorBoundary>,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong");
    expect(alert).not.toHaveTextContent(MARKER);
  });

  it("reports the error to Sentry with the message scrubbed", async () => {
    render(
      <AppErrorBoundary>
        <Bomb />
      </AppErrorBoundary>,
    );
    await Sentry.flush();

    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).not.toContain(MARKER);
  });
});
