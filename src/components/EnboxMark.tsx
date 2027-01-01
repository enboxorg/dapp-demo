export function EnboxMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="enbox-mark"
    >
      <rect x="4" y="10" width="16" height="16" rx="2.5" fill="currentColor" opacity="0.26" />
      <rect x="8" y="8" width="16" height="16" rx="2.5" fill="currentColor" opacity="0.56" />
      <rect x="12" y="6" width="16" height="16" rx="2.5" fill="currentColor" />
    </svg>
  );
}
