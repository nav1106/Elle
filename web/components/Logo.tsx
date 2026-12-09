import Link from "next/link";

/** Scanline elephant mark + wordmark. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <pattern id="elle-scan" width="32" height="3" patternUnits="userSpaceOnUse">
          <rect width="32" height="1.7" fill="currentColor" />
        </pattern>
        <clipPath id="elle-clip">
          <ellipse cx="19" cy="18" rx="10" ry="7.5" />
          <ellipse cx="10.5" cy="13" rx="7" ry="6.5" />
          <rect x="11" y="21" width="4.4" height="9" rx="1.5" />
          <rect x="23" y="21" width="4.4" height="9" rx="1.5" />
          <path d="M5 14 Q2 19 3.5 24 Q4.5 27 7 26 L7.2 23.5 Q6 22 7.5 16 Z" />
        </clipPath>
      </defs>
      <rect width="32" height="32" fill="url(#elle-scan)" clipPath="url(#elle-clip)" />
      <rect x="8" y="11" width="2.2" height="2.2" fill="var(--bg)" />
    </svg>
  );
}

export default function Logo() {
  return (
    <Link href="/" aria-label="Elle, home" style={{ display: "inline-flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
      <Mark />
      <span style={{ fontFamily: "var(--f-pixel)", fontSize: 20, fontWeight: 700, letterSpacing: "0.02em" }}>ELLE</span>
    </Link>
  );
}
