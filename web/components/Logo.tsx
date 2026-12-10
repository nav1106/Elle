import Link from "next/link";
import { useId } from "react";

/** The elephant's outline for the mark: white shows lines, black cuts them (ear edge, eye). */
function Silhouette() {
  return (
    <>
      <ellipse cx="20.5" cy="17" rx="8.5" ry="6.8" fill="#fff" />
      <rect x="14" y="20.5" width="4.4" height="7.5" rx="2.2" fill="#fff" />
      <rect x="23" y="20.5" width="4.4" height="7.5" rx="2.2" fill="#fff" />
      <ellipse cx="17.8" cy="13" rx="4.6" ry="5.6" fill="#fff" stroke="#000" strokeWidth="1.1" />
      <circle cx="11.5" cy="12.5" r="7.8" fill="#fff" />
      <path d="M6 16.5 Q3.6 20 4.6 23.6 Q5.6 26.2 8.4 25.2" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="8.9" cy="11.6" r="1.25" fill="#000" />
    </>
  );
}

/** Scanline elephant mark: thick lines where the light falls (upper left), thin lines in shade. */
export function Mark({ size = 28 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <pattern id={`${id}t`} width="32" height="3" patternUnits="userSpaceOnUse">
          <rect y="0.5" width="32" height="1.9" fill="currentColor" />
        </pattern>
        <pattern id={`${id}n`} width="32" height="3" patternUnits="userSpaceOnUse">
          <rect y="1" width="32" height="0.9" fill="var(--moon, #806c79)" />
        </pattern>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
          <Silhouette />
        </mask>
        <clipPath id={`${id}l`}>
          <circle cx="9.5" cy="8" r="14.5" />
        </clipPath>
      </defs>
      <rect width="32" height="32" fill={`url(#${id}n)`} mask={`url(#${id}m)`} />
      <rect width="32" height="32" fill={`url(#${id}t)`} mask={`url(#${id}m)`} clipPath={`url(#${id}l)`} />
      <ellipse cx="8" cy="15.2" rx="1.5" ry="0.95" fill="var(--decant, #c1a0ac)" />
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
