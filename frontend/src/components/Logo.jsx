/** A lot with its new line in survey pink. The favicon in index.html is the same drawing. */
export default function Logo({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8L28 4V28H4Z" stroke="currentColor" />
      <path d="M17.5 6V28" stroke="#c2185b" strokeDasharray="5 3" />
    </svg>
  );
}
