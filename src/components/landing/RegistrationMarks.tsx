/** Printer's corner marks, used on the two sheets that should feel press-printed. */
export function RegistrationMarks() {
  return (
    <div className="pointer-events-none absolute inset-3 text-[#292827]/35 sm:inset-5" aria-hidden="true">
      {[
        'left-0 top-0',
        'right-0 top-0 rotate-90',
        'right-0 bottom-0 rotate-180',
        'left-0 bottom-0 -rotate-90',
      ].map((place) => (
        <svg key={place} viewBox="0 0 24 24" className={`absolute h-5 w-5 ${place}`} fill="none">
          <path d="M8 0v24M0 8h24" stroke="currentColor" strokeWidth="1" />
          <circle cx="8" cy="8" r="4" stroke="currentColor" strokeWidth="1" />
        </svg>
      ))}
    </div>
  );
}
