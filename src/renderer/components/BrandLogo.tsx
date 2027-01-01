/**
 * Minimal geometric emblem + clean single-line wordmark.
 * Zero pill badges, zero undersized micro-labels.
 */
export function BrandLogo({
  compact = false,
}: {
  compact?: boolean;
  subtitle?: string;
}) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        dir="ltr"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#141518]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 200 200" className="h-6 w-6" fill="none" role="img" aria-label="OTTS Gym logo">
          <path d="M 68 30 H 158 L 96 138 H 62 L 116 44 H 76 L 44 100 L 58 124 L 46 144 L 22 100 Z" fill="#fafafa" />
          <path d="M 132 170 H 42 L 104 62 H 138 L 84 156 H 124 L 156 100 L 142 76 L 154 56 L 178 100 Z" fill="#fafafa" />
          <polygon points="168,28 118,116 102,116 124,78" fill="#ea580c" />
          <polygon points="32,172 82,84 98,84 76,122" fill="#ea580c" />
        </svg>
      </div>
      {!compact && (
        <span className="lat whitespace-nowrap text-[15px] font-bold tracking-[-0.02em] text-[var(--cb-text)]">
          OTTS Gym
        </span>
      )}
    </div>
  );
}
