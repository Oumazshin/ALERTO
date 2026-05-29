// Driver HUD — ultra-minimal, glanceable, NO numbers
function DriverView() {
  const { currentState, calibrated, now } = useALERTO();
  const s = currentState;

  const palette = {
    ALERT: {
      text: 'text-emerald-300',
      glyphColor: '#34d399',
      ring: 'rgba(52,211,153,0.18)',
      label: 'Alert',
      sub: 'Drive safely',
      anim: 'breathe-slow',
    },
    DROWSY: {
      text: 'text-amber-300',
      glyphColor: '#fbbf24',
      ring: 'rgba(251,191,36,0.32)',
      label: 'Drowsy',
      sub: 'Pull over and rest',
      anim: 'breathe-med',
    },
    DISTRACTED: {
      text: 'text-red-300',
      glyphColor: '#f87171',
      ring: 'rgba(248,113,113,0.42)',
      label: 'Distracted',
      sub: 'Eyes on the road',
      anim: 'breathe-fast',
    },
  }[s.id];

  const ringClass = s.id === 'ALERT'
    ? 'ring-emerald-300/30'
    : s.id === 'DROWSY'
      ? 'ring-amber-300/30'
      : 'ring-red-300/30';

  return (
    <div className="stage p-5">
      <div className="relative flex-1 monitor rounded-3xl flex items-center justify-center overflow-hidden min-h-0">
      {/* Calibration warning — soft top banner */}
      {!calibrated && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[12px] text-amber-300 z-10 bg-slate-900/80 border border-slate-800/70">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
          Baseline not calibrated — readings may be inaccurate
        </div>
      )}

      <div className="relative flex flex-col items-center gap-14">
        {/* Diffuse halo behind glyph — breathes with state */}
        <div className={`absolute ${palette.anim} top-[-80px] left-1/2 -translate-x-1/2 w-[640px] h-[640px] rounded-full pointer-events-none halo-${s.id.toLowerCase()}`}></div>

        {/* Glyph in concentric rings */}
        <div className="relative w-[360px] h-[360px] flex items-center justify-center">
          <div className={`absolute inset-0 rounded-full ring-2 ${ringClass}`}></div>
          <div className={`absolute inset-8 rounded-full ring ${ringClass}`}></div>

          <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90 opacity-50">
            {Array.from({length: 60}).map((_, i) => {
              const a = (i/60)*Math.PI*2;
              const r1 = 96, r2 = i % 5 === 0 ? 88 : 92;
              return (
                <line key={i}
                  x1={100 + Math.cos(a)*r1} y1={100 + Math.sin(a)*r1}
                  x2={100 + Math.cos(a)*r2} y2={100 + Math.sin(a)*r2}
                  stroke={palette.glyphColor}
                  strokeWidth={i % 5 === 0 ? 0.8 : 0.5}
                  opacity={i % 5 === 0 ? 0.85 : 0.35} />
              );
            })}
          </svg>

          <BigGlyph kind={s.id} color={palette.glyphColor} />
        </div>

        <div className="relative text-center">
          <div className={`text-8xl font-medium tracking-tight ${palette.text}`}>{palette.label}</div>
          <div className="mt-5 text-2xl text-slate-400">{palette.sub}</div>
        </div>
      </div>

      {/* Clock — anchored to monitor, not the breathing column */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[12px] text-slate-600 font-mono tabular">
        {fmtTime(now)}
      </div>
      </div>
    </div>
  );
}

const BigGlyph = React.memo(function BigGlyph({ kind, color }) {
  const size = 180;
  if (kind === 'ALERT') {
    return (
      <svg viewBox="0 0 120 120" width={size} height={size}>
        <path d="M60 12 L102 28 V58 C102 86 84 105 60 113 C36 105 18 86 18 58 V28 Z"
          fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M42 60 L55 73 L80 46" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'DROWSY') {
    return (
      <svg viewBox="0 0 120 120" width={size} height={size}>
        <path d="M20 68 Q60 44 100 68" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
        {[28,40,52,64,76,88].map((x,i) => (
          <line key={i} x1={x} y1={68-Math.abs(i-2.5)*2.4} x2={x} y2={80-Math.abs(i-2.5)*2.4}
                stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        ))}
        <text x="74" y="34" fill={color} fontFamily="Space Grotesk" fontWeight="500" fontSize="22">Z</text>
        <text x="92" y="22" fill={color} fontFamily="Space Grotesk" fontWeight="500" fontSize="14" opacity="0.7">z</text>
      </svg>
    );
  }
  // DISTRACTED — exclamation triangle
  return (
    <svg viewBox="0 0 120 120" width={size} height={size}>
      <path d="M60 14 L108 100 H12 Z" fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" />
      <line x1="60" y1="46" x2="60" y2="78" stroke={color} strokeWidth="5" strokeLinecap="round" />
      <circle cx="60" cy="90" r="3.2" fill={color} />
    </svg>
  );
});

Object.assign(window, { DriverView });
