export function Logo({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1fb5a6"/><stop offset="1" stop-color="#0b5f59"/></linearGradient></defs>
      <rect width="512" height="512" rx="120" fill="url(#lg)" />
      <g fill="none" stroke="#fff" strokeLinecap="round">
        <circle cx="256" cy="256" r="130" strokeWidth="30" />
        <g strokeWidth="16"><line x1="296.0" y1="256.0" x2="374.0" y2="256.0"/><line x1="276.0" y1="290.6" x2="315.0" y2="358.2"/><line x1="236.0" y1="290.6" x2="197.0" y2="358.2"/><line x1="216.0" y1="256.0" x2="138.0" y2="256.0"/><line x1="236.0" y1="221.4" x2="197.0" y2="153.8"/><line x1="276.0" y1="221.4" x2="315.0" y2="153.8"/></g>
        <circle cx="256" cy="256" r="30" fill="#fff" stroke="none" />
      </g>
    </svg>
  );
}
