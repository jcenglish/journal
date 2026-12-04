import { ErrorBoundary } from "@sentry/react";
import type { ReactNode } from "react";
import styles from "./AppErrorBoundary.module.css";

function Fallback() {
  return (
    <div className={styles.fallback} role="alert">
      <h1>Something went wrong</h1>
      <p>Reload the page and log in again to continue.</p>
    </div>
  );
}

export function AppErrorBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary fallback={<Fallback />}>{children}</ErrorBoundary>;
}
