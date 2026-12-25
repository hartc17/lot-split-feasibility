import { COLORS } from '../config';

/** A lot with its new line, for the navy header. The favicon in index.html is the same drawing. */
export default function Logo({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8L28 4V28H4Z" stroke="currentColor" />
      <path d="M17.5 6V28" stroke={COLORS.markOnBrand} strokeDasharray="5 3" />
    </svg>
  );
}
