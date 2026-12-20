// Brand mark: a wake, three websites linked by a widening trail.
export default function Logo({ className = "", dark = false }: { className?: string; dark?: boolean }) {
  return (
    <svg viewBox="0 0 40 24" className={className} aria-hidden="true" focusable="false">
      <path d="M3 18 C 12 18, 16 6, 27 6 S 37 10, 37 10" fill="none" stroke={dark ? "#3DE0FF" : "#0A6F8C"} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3 21 C 14 21, 18 11, 29 11" fill="none" stroke="#8B5CF6" strokeWidth="1.3" strokeLinecap="round" opacity=".85" />
      <circle cx="3" cy="18" r="2.4" fill="#8B5CF6" />
      <circle cx="18.5" cy="11" r="2" fill="#5B3FD6" />
      <circle cx="37" cy="10" r="2.8" fill={dark ? "#3DE0FF" : "#0A6F8C"} />
    </svg>
  );
}
