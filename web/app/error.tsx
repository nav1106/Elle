"use client";

import ErrorScene from "@/components/ErrorScene";

export default function RouteError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorScene code={500} onRetry={reset} />;
}
