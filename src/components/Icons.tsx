// Inline icon set, drawn to match the game client's top-bar icons. No icon dependency.
type P = { className?: string };

/** Collapse / downloads tray, as in the game client's top-left corner. */
export const MenuIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
    <path d="M5 4.5h14" />
    <path d="M8 9.5l4 4 4-4" strokeLinejoin="miter" />
    <path d="M4 15v5h16v-5" />
  </svg>
);

const GEAR_TEETH = Array.from({ length: 8 }, (_, i) => i * 45);

export const GearIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className}>
    <mask id="gear-hole">
      <rect width="24" height="24" fill="#fff" />
      <circle cx="12" cy="12" r="3.1" fill="#000" />
    </mask>
    <g fill="currentColor" mask="url(#gear-hole)">
      <circle cx="12" cy="12" r="7.2" />
      {GEAR_TEETH.map((deg) => (
        <rect key={deg} x="10.2" y="1.6" width="3.6" height="5" rx="0.8" transform={`rotate(${deg} 12 12)`} />
      ))}
    </g>
  </svg>
);

export const ChevronLeft = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
    <path d="M15.5 5 7.5 12l8 7Z" />
  </svg>
);

export const ChevronRight = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
    <path d="m8.5 5 8 7-8 7Z" />
  </svg>
);

export const SearchIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </svg>
);

export const UserIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <circle cx="12" cy="8" r="4.5" />
    <path d="M3 22c0-5 4-8 9-8s9 3 9 8Z" />
  </svg>
);

export const PowerIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
    <path d="M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0" />
  </svg>
);
