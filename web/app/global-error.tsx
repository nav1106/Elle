"use client";

import "./globals.css";
import ErrorScene from "@/components/ErrorScene";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <ErrorScene code={500} onRetry={reset} />
      </body>
    </html>
  );
}
