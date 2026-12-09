/** The one arrow: same stroke as the drop-slot arrow. */
export default function Arrow({ dir = "right", className }: { dir?: "right" | "left"; className?: string }) {
  return (
    <svg className={className} width="16" height="10" viewBox="0 0 22 12" aria-hidden="true"
      style={{ display: "inline-block", verticalAlign: "middle", transform: dir === "left" ? "scaleX(-1)" : undefined }}>
      <path d="M0 6h19M14 1l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
