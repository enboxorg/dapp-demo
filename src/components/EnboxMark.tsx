export function EnboxMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="enbox-mark"
    >
      <rect x="4" y="4" width="20" height="20" rx="4" stroke="currentColor" strokeWidth="2" opacity="0.35" />
      <rect x="10" y="10" width="20" height="20" rx="4" stroke="currentColor" strokeWidth="2" opacity="0.62" />
      <rect x="16" y="16" width="20" height="20" rx="4" stroke="currentColor" strokeWidth="2" />
      <circle cx="26" cy="26" r="2.75" fill="currentColor" />
    </svg>
  );
}
