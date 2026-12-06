// Tilted top-down pitch drawn line by line, with a passing move that ends in the net.
// Pure SVG + CSS/SMIL animation (no JS loop); static under prefers-reduced-motion.
const PASS = "M150 320 L330 190 L468 420 L640 250 L790 360 L948 320";
const MATES = [[150, 320], [330, 190], [468, 420], [640, 250], [790, 360]];
const RIVALS = [[260, 300], [420, 260], [560, 360], [700, 300], [860, 250], [860, 420], [940, 320]];

export function HeroPitch({ uid = "hp" }) {
  return (
    <div className="pitch" aria-hidden="true">
      <svg viewBox="0 0 1000 640" className="pitch__svg">
        <defs>
          <linearGradient id={`${uid}-pitchGrass`} x1="0" x2="1">
            <stop offset="0" stopColor="#e8f5ee" />
            <stop offset="1" stopColor="#e6eefc" />
          </linearGradient>
          <linearGradient id={`${uid}-passGrad`} x1="0" x2="1">
            <stop offset="0" stopColor="#0fa37f" stopOpacity="0.15" />
            <stop offset="1" stopColor="#3561f2" />
          </linearGradient>
          <pattern id={`${uid}-mow`} width="100" height="640" patternUnits="userSpaceOnUse">
            <rect width="50" height="640" fill="rgba(15,163,127,0.05)" />
          </pattern>
        </defs>
        <rect x="40" y="40" width="920" height="560" rx="18" fill={`url(#${uid}-pitchGrass)`} />
        <rect x="40" y="40" width="920" height="560" rx="18" fill={`url(#${uid}-mow)`} />
        <g className="pitch__lines" fill="none" stroke="#0b1b2b" strokeOpacity="0.16" strokeWidth="2.5" strokeLinecap="round">
          <rect x="40" y="40" width="920" height="560" rx="18" pathLength="1" />
          <path d="M500 40 V600" pathLength="1" />
          <circle cx="500" cy="320" r="78" pathLength="1" />
          <path d="M40 180 H200 V460 H40" pathLength="1" />
          <path d="M960 180 H800 V460 H960" pathLength="1" />
          <path d="M40 250 H100 V390 H40" pathLength="1" />
          <path d="M960 250 H900 V390 H960" pathLength="1" />
          <path d="M200 270 A62 62 0 0 1 200 370" pathLength="1" />
          <path d="M800 270 A62 62 0 0 0 800 370" pathLength="1" />
        </g>
        <circle cx="500" cy="320" r="5" fill="#0b1b2b" fillOpacity="0.25" />
        <rect x="960" y="280" width="22" height="80" rx="4" className="pitch__net" />
        {RIVALS.map(([x, y], i) => <circle key={`r${i}`} cx={x} cy={y} r="11" className="pitch__rival" style={{ "--i": i }} />)}
        <path d={PASS} className="pitch__trail" pathLength="1" />
        {MATES.map(([x, y], i) => (
          <g key={`m${i}`} className="pitch__mate" style={{ "--i": i }}>
            <circle cx={x} cy={y} r="24" className="pitch__ring" />
            <circle cx={x} cy={y} r="12" className="pitch__dot" />
          </g>
        ))}
        <g className="pitch__ball">
          <circle r="9" fill="#fff" stroke="#0b1b2b" strokeWidth="2" />
          <path d="M0 -4 L3.8 -1.2 L2.4 3.2 L-2.4 3.2 L-3.8 -1.2 Z" fill="#0b1b2b" />
          <animateMotion dur="7s" repeatCount="indefinite" path={PASS} keyPoints="0;0.17;0.38;0.58;0.78;1;1" keyTimes="0;0.15;0.32;0.5;0.68;0.86;1" calcMode="linear" />
        </g>
      </svg>
    </div>
  );
}
