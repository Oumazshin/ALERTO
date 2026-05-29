// System View — clean primary surface with Deep Analytics drawer
const { useState: useStateS, useEffect: useEffectS, useMemo: useMemoS, memo } = React;

function SystemView() {
  const { m, currentState, log, profile, scenario, calibrated, sessionStart, now } = useALERTO();
  const [drawerOpen, setDrawerOpen] = useStateS(false);

  // Esc closes drawer; D toggles drawer (when target isn't an input); lock body scroll while open
  useEffectS(() => {
    const onKey = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape' && drawerOpen) setDrawerOpen(false);
      if ((e.key === 'd' || e.key === 'D') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setDrawerOpen(v => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  useEffectS(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prevOverflow; };
  }, [drawerOpen]);

  const perclosDanger = m.perclos > BASELINE.PERCLOS_THRESHOLD;
  const headDanger    = Math.abs(m.pitch) > 20 || Math.abs(m.yaw) > 20;
  const marDanger     = m.mar > 0.34;

  return (
    <div className="stage px-8 py-5">
      <div className="flex flex-col gap-5 flex-1 min-h-0">

      {/* Top bar — cleaner hierarchy: H1 + pills row, then thin metadata strip */}
      <div className="shrink-0 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-[28px] font-medium tracking-tight text-slate-50">Live monitoring</h2>
            <StatePill state={currentState} size="lg" />
            {!calibrated && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-300 px-2.5 py-1 rounded-full bg-amber-500/[0.08]">
                <span className="w-1 h-1 rounded-full bg-amber-400"></span>
                Not calibrated
              </span>
            )}
            {scenario !== 'AUTO' && (
              <span
                className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 px-2.5 py-1 rounded-full surface-2"
                title="Demo mode: ground-truth label forced for confusion-matrix accumulation"
              >
                <span className="w-1 h-1 rounded-full bg-cyan-400"></span>
                Demo · ground truth = {scenario.toLowerCase()}
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center gap-3 text-[12.5px] text-slate-500">
            <span><span className="text-slate-300">{profile.label}</span> baseline</span>
            <span className="text-slate-700">·</span>
            <span>Subject <span className="text-slate-300 font-mono">{profile.subject}</span></span>
            <span className="text-slate-700">·</span>
            <span>Uptime <span className="text-slate-300 font-mono tabular">{fmtUptime(now - sessionStart)}</span></span>
            <span className="text-slate-700">·</span>
            <span>{m.fps} fps · {m.latency} ms latency</span>
          </div>
        </div>
        <button
          onClick={() => setDrawerOpen(true)}
          className="px-4 py-2 rounded-full surface-2 hover:bg-white/[0.06] text-slate-200 text-[13px] font-medium flex items-center gap-2 transition shrink-0"
          title="Open Deep analytics (D)"
        >
          Deep analytics
          <kbd className="text-[9.5px] font-mono px-1 py-px rounded bg-slate-900 text-slate-500 -mr-1">D</kbd>
        </button>
      </div>

      {/* Main area: camera + side primary metrics */}
      <div className="flex-1 grid grid-cols-12 gap-5 min-h-0 overflow-hidden">
        {/* Camera feed — borderless */}
        <div className="col-span-8 min-h-0 relative monitor rounded-2xl overflow-hidden">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-[58%] aspect-square opacity-95">
                <FaceMesh ear={m.ear} mar={m.mar} pitch={m.pitch} yaw={m.yaw} roll={m.roll} />
              </div>
            </div>

            {/* Vignette */}
            <div className="absolute inset-0 pointer-events-none vignette-70"></div>

            {/* Top-left: stream label */}
            <div className="absolute top-5 left-5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 blink"></span>
                Live · Front camera
              </span>
            </div>

            {/* Top-right: big state */}
            <div className="absolute top-5 right-5">
              <StatePill state={currentState} size="xl" />
            </div>

            {/* Bottom-left: clean caption */}
            <div className="absolute bottom-5 left-5 text-[11.5px] text-slate-500">
              468 facial landmarks · 30 fps
            </div>

            {/* Bottom-right: keyboard hint */}
            <div className="absolute bottom-5 right-5 text-[10.5px] text-slate-600 flex items-center gap-1.5">
              Press <kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-900/60 text-slate-400">D</kbd> for analytics
            </div>
        </div>

        {/* Right column — 4 primary cards */}
        <div className="col-span-4 grid grid-rows-4 gap-4 min-h-0">

          <PrimaryCard
            title="Ocular"
            chip={perclosDanger ? 'High closure' : 'Normal'}
            chipColor={perclosDanger ? 'amber' : 'slate'}
          >
            <div className="grid grid-cols-2 gap-5">
              <Stat label="EAR" value={m.ear.toFixed(3)} sub={`EAR_baseline ${BASELINE.EAR}`} danger={perclosDanger} />
              <Stat label="PERCLOS" value={`${m.perclos}%`} sub="threshold 35%" danger={perclosDanger} />
            </div>
          </PrimaryCard>

          <PrimaryCard
            title="Oral"
            chip={marDanger ? 'Yawning' : 'Normal'}
            chipColor={marDanger ? 'amber' : 'slate'}
          >
            <Stat label="MAR" value={m.mar.toFixed(2)} sub={`MAR_baseline ${BASELINE.MAR}`} danger={marDanger} big />
          </PrimaryCard>

          <PrimaryCard
            title="Spatial"
            chip={headDanger ? 'Off-axis' : 'Centered'}
            chipColor={headDanger ? 'red' : 'slate'}
          >
            <div className="grid grid-cols-3 gap-3">
              <PoseStat label="Pitch" v={m.pitch} />
              <PoseStat label="Yaw"   v={m.yaw} />
              <PoseStat label="Roll"  v={m.roll} />
            </div>
            <div className="text-[10.5px] text-slate-500 mt-2">Distracted: pitch/yaw &gt; 20°, sustained ≥ 2s</div>
          </PrimaryCard>

          <PrimaryCard
            title="Edge Performance"
            chip={m.latency < 200 ? 'Healthy' : 'Slow'}
            chipColor={m.latency < 200 ? 'emerald' : 'red'}
          >
            <div className="grid grid-cols-2 gap-5">
              <Stat label="FPS" value={m.fps} sub="target 30" />
              <Stat label="Latency" value={`${m.latency}`} unit="ms" sub="budget 200 ms" />
            </div>
          </PrimaryCard>
        </div>
      </div>

      {/* Deep Analytics drawer */}
      {drawerOpen && <DeepAnalyticsDrawer onClose={() => setDrawerOpen(false)} />}
      </div>
    </div>
  );
}

// ── Primary card ─────────────────────────────────────────────────
const PrimaryCard = memo(function PrimaryCard({ title, chip, chipColor = 'slate', children }) {
  const chipMap = {
    slate:   { dot: 'bg-slate-500', text: 'text-slate-400' },
    emerald: { dot: 'bg-emerald-400', text: 'text-emerald-300' },
    amber:   { dot: 'bg-amber-400', text: 'text-amber-300' },
    red:     { dot: 'bg-red-500', text: 'text-red-300' },
  }[chipColor];
  return (
    <div className="surface rounded-2xl px-5 py-4 flex flex-col justify-between min-h-0">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[13px] font-medium tracking-tight text-slate-300">{title}</h3>
        <span className={`inline-flex items-center gap-1.5 text-[11px] ${chipMap.text}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${chipMap.dot}`}></span>
          {chip}
        </span>
      </div>
      <div>{children}</div>
    </div>
  );
});

const Stat = memo(function Stat({ label, value, unit, sub, danger, big }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] text-slate-500">{label}</span>
      <div className="flex items-baseline gap-1.5">
        <span className={`${big ? 'text-4xl' : 'text-3xl'} font-mono font-medium tabular ${danger ? 'text-amber-300' : 'text-slate-50'}`}>{value}</span>
        {unit && <span className="text-sm text-slate-500 font-mono">{unit}</span>}
      </div>
      {sub && <span className="text-[10.5px] text-slate-600">{sub}</span>}
    </div>
  );
});

const PoseStat = memo(function PoseStat({ label, v }) {
  // Roll deviations don't trigger Distracted per thesis — pitch/yaw only
  const isAxisChecked = label === 'Pitch' || label === 'Yaw';
  const d = isAxisChecked && Math.abs(v) > 20;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className={`text-2xl font-mono font-medium tabular ${d ? 'text-red-300' : 'text-slate-50'}`}>{v.toFixed(1)}°</span>
    </div>
  );
});

// ── Deep Analytics Drawer ────────────────────────────────────────
// Dense bento dashboard for thesis defense. Four sections:
//   1. SVM evaluation (precision/recall/F1/mAP + FPR highlight)
//   2. Real-time biometric feature streams (ocular / oral / spatial)
//   3. Algorithmic error & edge performance (NME / FPS / latency)
//   4. Confusion matrix + live event log
function DeepAnalyticsDrawer({ onClose }) {
  const {
    m, log, currentState, profile,
    confusionMatrix, resetConfusionMatrix, scenario,
  } = useALERTO();
  const earSeries     = useRolling(m.ear, 60);
  const perclosSeries = useRolling(m.perclos, 60);
  const marSeries     = useRolling(m.mar, 60);
  const latencySeries = useRolling(m.latency, 60);
  const fpsSeries     = useRolling(m.fps, 60);

  const perclosDanger = m.perclos > BASELINE.PERCLOS_THRESHOLD;
  const headDanger    = Math.abs(m.pitch) > 20 || Math.abs(m.yaw) > 20;
  const marDanger     = m.mar > 0.34;

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="flex-1 backdrop-enter cursor-pointer drawer-backdrop"
        onClick={onClose}
      ></div>

      {/* Drawer panel */}
      <aside className="w-[880px] drawer-enter flex flex-col shadow-2xl drawer-bg">
        {/* Header */}
        <header className="shrink-0 px-7 pt-6 pb-5 flex items-start justify-between border-b border-slate-800">
          <div>
            <div className="flex items-center gap-3 mb-1.5">
              <h2 className="text-[22px] font-medium tracking-tight text-slate-50">Deep analytics</h2>
              <StatePill state={currentState} />
            </div>
            <p className="text-[12.5px] text-slate-400 max-w-md leading-relaxed">
              Live SVM evaluation, biometric feature streams, edge performance and confusion matrix for the
              <span className="text-slate-200"> {profile.label} </span>baseline.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg hover:bg-slate-900 text-slate-400 hover:text-slate-200 flex items-center justify-center transition border border-slate-800"
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4">
              <path d="M6 6l12 12M6 18L18 6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {/* Grid body — 2 defined rows: biometrics on top, log on bottom */}
        <div className="flex-1 overflow-y-auto no-bar bg-slate-950/30 p-5 flex flex-col gap-4">

          {/* ── ROW 1: Performance sparklines ── */}
          <div className="grid grid-cols-2 gap-4 shrink-0">
            <TrendCard label="FPS" value={m.fps} data={fpsSeries} color="#34d399" min={24} max={32} />
            <TrendCard label="Latency (ms)" value={m.latency} data={latencySeries} color="#22d3ee" min={6} max={28} />
          </div>

          {/* ── ROW 2: Biometrics — fills remaining space ── */}
          <div className="flex-1 grid grid-cols-3 gap-4 min-h-0">

            {/* Ocular */}
            <div className="surface rounded-2xl p-5 flex flex-col justify-between gap-5 card-ocular min-h-0">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-slate-200 font-medium">Ocular</span>
                {perclosDanger && <span className="w-2 h-2 rounded-full bg-amber-400 pulse-ring"></span>}
              </div>
              <MetricBar
                label="PERCLOS" value={m.perclos} max={100} threshold={35}
                unit="%" danger={perclosDanger}
              />
              <div className="grid grid-cols-2 gap-3">
                <KV k="EAR_LIVE" v={m.ear.toFixed(3)} />
                <KV k="BASELINE" v={BASELINE.EAR.toFixed(3)} />
              </div>
            </div>

            {/* Oral */}
            <div className="surface rounded-2xl p-5 flex flex-col justify-between gap-5 card-oral min-h-0">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-slate-200 font-medium">Oral</span>
                {marDanger && <span className="w-2 h-2 rounded-full bg-amber-400 pulse-ring"></span>}
              </div>
              <MetricBar
                label="MAR" value={m.mar} max={0.6} threshold={0.34}
                unit="" danger={marDanger} decimals={2}
              />
              <div className="grid grid-cols-2 gap-3">
                <KV k="YAWNS (5M)" v={m.yawns} />
                <KV k="BASELINE" v={BASELINE.MAR.toFixed(3)} />
              </div>
            </div>

            {/* Spatial */}
            <div className="surface rounded-2xl p-5 flex flex-col gap-3 card-spatial min-h-0">
              <div className="flex items-center justify-between shrink-0">
                <span className="text-[13px] text-slate-200 font-medium">Spatial Tracking</span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                  headDanger
                    ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                    : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                }`}>{headDanger ? 'BREACH' : 'NOMINAL'}</span>
              </div>
              {/* Radar fills remaining space */}
              <div className="flex-1 min-h-0">
                <PoseScope yaw={m.yaw} pitch={m.pitch} />
              </div>
              <div className="grid grid-cols-3 border border-slate-800/60 rounded-xl overflow-hidden text-center shrink-0">
                <div className="py-2.5 px-1">
                  <div className="text-[9.5px] text-slate-500 uppercase tracking-widest mb-1">Pitch</div>
                  <div className={`text-[14px] font-mono font-semibold tabular ${Math.abs(m.pitch) > 20 ? 'text-red-400' : 'text-slate-100'}`}>{m.pitch.toFixed(1)}°</div>
                </div>
                <div className="py-2.5 px-1 border-x border-slate-800/60">
                  <div className="text-[9.5px] text-slate-500 uppercase tracking-widest mb-1">Yaw</div>
                  <div className={`text-[14px] font-mono font-semibold tabular ${Math.abs(m.yaw) > 20 ? 'text-red-400' : 'text-slate-100'}`}>{m.yaw.toFixed(1)}°</div>
                </div>
                <div className="py-2.5 px-1">
                  <div className="text-[9.5px] text-slate-500 uppercase tracking-widest mb-1">Roll</div>
                  <div className="text-[14px] font-mono font-semibold tabular text-slate-100">{m.roll.toFixed(1)}°</div>
                </div>
              </div>
            </div>
          </div>

          {/* ── ROW 3: Event Log ── */}
          <div className="surface rounded-2xl flex flex-col shrink-0 h-[220px]">
            <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-slate-800/80 shrink-0">
              <span className="text-[13px] font-medium text-slate-100">Event Log</span>
              <span className="text-[11px] text-slate-500">{log.length} events</span>
            </div>
            <div className="overflow-y-auto no-bar flex-1 relative">
              <div className="absolute inset-0">
                {log.slice(0, 40).map((e, i) => (
                  <LogRow key={i} entry={e} last={i === log.slice(0,40).length - 1} />
                ))}
              </div>
            </div>
          </div>

        </div>
      </aside>
    </div>
  );
}

// ── Drawer sub-components ────────────────────────────────────────
function Section({ title, subtitle, children, action }) {
  return (
    <section>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[14px] font-medium tracking-tight text-slate-100">{title}</h3>
          {subtitle && <p className="text-[12px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}









// MetricBar — clean horizontal bar with prominent value and inline threshold
const MetricBar = memo(function MetricBar({ label, value, max, threshold, unit, danger, decimals = 0 }) {
  const pct = clamp((value / max) * 100, 0, 100);
  const thrPct = (threshold / max) * 100;
  const displayVal = decimals > 0 ? value.toFixed(decimals) : Math.round(value);

  return (
    <div className="flex-1 flex flex-col justify-center">
      <div className="flex items-end justify-between mb-3">
        <span className="text-[12.5px] text-slate-400 font-medium tracking-wide">{label}</span>
        <span className={`text-4xl font-mono font-semibold tabular ${danger ? 'text-red-400' : 'text-slate-50'}`}>
          {displayVal}<span className="text-xl text-slate-500 ml-1">{unit}</span>
        </span>
      </div>
      
      <div className="relative h-2.5 bg-slate-800/80 rounded-full overflow-visible">
        <div 
          className={`absolute top-0 left-0 bottom-0 rounded-full ${danger ? 'bg-red-500' : 'bg-cyan-400'} w-[${pct}%] transition-all duration-200 ease-out`}
        ></div>
        
        {/* Threshold marker */}
        <div 
          className={`absolute top-[-6px] bottom-[-6px] w-1 bg-amber-400 rounded-full shadow-[0_0_8px_rgba(251,191,36,0.5)] z-10 left-[${thrPct}%] -translate-x-1/2`}
          title={`Threshold: ${threshold}${unit}`}
        ></div>
      </div>
      
      <div className="flex items-center justify-between mt-2 px-0.5 text-[10px] font-mono text-slate-500">
        <span>0</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  );
});

// BigGaugeArc kept for reference but no longer used in the drawer

const KV = memo(function KV({ k, v }) {
  return (
    <div className="surface rounded-xl px-3.5 py-3">
      <div className="text-[10.5px] text-slate-500">{k}</div>
      <div className="text-[14px] font-mono tabular text-slate-100 mt-1">{v}</div>
    </div>
  );
});

const Gauge = memo(function Gauge({ label, value, max, threshold, unit, danger, valueLabel }) {
  const pct = clamp((value / max) * 100, 0, 100);
  const thrPct = (threshold / max) * 100;
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[12.5px] text-slate-300">{label}</span>
        <span className={`text-[12px] font-mono tabular ${danger ? 'text-red-300' : 'text-slate-200'}`}>{valueLabel ?? value.toFixed(0)}{!valueLabel && unit}</span>
      </div>
      <div className="relative h-1.5 bg-white/[0.05] rounded-full overflow-visible">
        <div className={`h-full rounded-full ${danger ? 'bg-red-400' : 'bg-cyan-400'}`}
          style={{width: `${pct}%`, transition: 'width 200ms'}}></div>
        <div className="absolute top-[-4px] bottom-[-4px] w-0.5 bg-amber-300/80 rounded"
          style={{left: `${thrPct}%`}} title={`threshold ${threshold}${unit}`}></div>
      </div>
    </div>
  );
});

const TrendCard = memo(function TrendCard({ label, value, data, color, min, max }) {
  return (
    <div className="surface rounded-2xl p-4">
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[11px] text-slate-500">{label}</span>
        <span className="text-[12.5px] font-mono tabular text-slate-100">{value}</span>
      </div>
      <Sparkline data={data} color={color} min={min} max={max} height={36} />
    </div>
  );
});

const PoseScope = memo(function PoseScope({ yaw, pitch }) {
  const danger = Math.abs(yaw) > 20 || Math.abs(pitch) > 20;
  const accentColor = danger ? '#f87171' : '#22d3ee';
  const accentFill  = danger ? 'rgba(248,113,113,0.06)' : 'rgba(34,211,238,0.03)';

  // Map degrees to SVG units — viewBox is -32..32 so 1 unit ≈ 1.6°
  const px = clamp(yaw  * (28 / 30), -28, 28);
  const py = clamp(-pitch * (28 / 30), -28, 28);

  return (
    // Centered container that fills available height without overflowing
       <div className={`w-full h-full flex items-center justify-center`}>
         <div className={`relative h-full max-w-full rounded-xl overflow-hidden flex items-center justify-center ${danger ? 'pose-danger' : 'pose-normal'} aspect-square max-h-full`}>
      >
        <svg
          viewBox="-36 -36 72 72"
          className="w-full h-full block max-h-full"
        >
        <defs>
          {/* Glow filter for the tracker */}
          <filter id="ps-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          {/* Clip to keep tracker within usable area */}
          <clipPath id="ps-clip"><rect x="-32" y="-32" width="64" height="64" /></clipPath>
        </defs>

        {/* Keyframe style — injected once */}
        <style>{`
          @keyframes ps-ripple {
            0%   { r: 2.5; opacity: 0.9; }
            100% { r: 8;   opacity: 0; }
          }
          .ps-ripple { animation: ps-ripple 1.8s ease-out infinite; }
        `}</style>

        {/* ── Background rings ── */}
        {/* Outermost reference ring */}
        <circle cx="0" cy="0" r="30" fill="none" stroke="rgba(148,163,184,0.07)" strokeWidth="0.4" />
        {/* Safe-zone boundary ring @ 20° */}
        <circle cx="0" cy="0" r="20" fill={accentFill} stroke={accentColor} strokeDasharray="2 3" strokeWidth="0.55" opacity="0.5" />
        {/* 10° ring */}
        <circle cx="0" cy="0" r="10" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="0.35" />

        {/* ── Grid crosshair ── */}
        <line x1="-32" y1="0" x2="32" y2="0" stroke="rgba(148,163,184,0.18)" strokeWidth="0.35" />
        <line x1="0" y1="-32" x2="0" y2="32" stroke="rgba(148,163,184,0.18)" strokeWidth="0.35" />

        {/* Degree tick marks */}
        {[-20, -10, 10, 20].map(t => (
          <React.Fragment key={t}>
            <line x1={t} y1="-1.2" x2={t} y2="1.2" stroke="rgba(148,163,184,0.4)" strokeWidth="0.35" />
            <line x1="-1.2" y1={t} x2="1.2" y2={t} stroke="rgba(148,163,184,0.4)" strokeWidth="0.35" />
          </React.Fragment>
        ))}

        {/* ── Corner axis labels ── */}
        <text x="23" y="-28" textAnchor="middle" fill="rgba(148,163,184,0.45)" fontSize="2.4" fontFamily="JetBrains Mono">+pitch</text>
        <text x="23" y="30.5" textAnchor="middle" fill="rgba(148,163,184,0.45)" fontSize="2.4" fontFamily="JetBrains Mono">−pitch</text>
        <text x="-23" y="-28" textAnchor="middle" fill="rgba(148,163,184,0.45)" fontSize="2.4" fontFamily="JetBrains Mono">−yaw</text>
        <text x="-23" y="30.5" textAnchor="middle" fill="rgba(148,163,184,0.45)" fontSize="2.4" fontFamily="JetBrains Mono">+yaw</text>

        {/* Safe-zone label */}
        <text x="-27" y="-18.5" fill="rgba(148,163,184,0.35)" fontSize="1.9" fontFamily="JetBrains Mono">20°</text>

        {/* ── Clipped tracker group ── */}
        <g clipPath="url(#ps-clip)">
          {/* Dashed tether from origin */}
          <line
            x1="0" y1="0" x2={px} y2={py}
            stroke={accentColor} strokeWidth="0.35" opacity="0.4" strokeDasharray="1.2 1.8"
            className="tether-line"
          />

          {/* Animated ripple (SVG-native, avoids CSS transform-origin issues) */}
          <circle className="ps-ripple" cx={px} cy={py} fill="none" stroke={accentColor} strokeWidth="0.5" />

          {/* Tracker group — smooth CSS translate */}
          <g transform={`translate(${px}, ${py})`}>
            {/* Glow bloom */}
            <circle r="2" fill={accentColor} filter="url(#ps-glow)" opacity="0.5" />
            {/* Solid core */}
            <circle r="1.6" fill={accentColor} />
            {/* White specular */}
            <circle r="0.55" fill="white" opacity="0.95" />
            {/* Reticle crosshair arms */}
            <path
              d="M-4 0 L-2 0 M4 0 L2 0 M0 -4 L0 -2 M0 4 L0 2"
              stroke={accentColor} strokeWidth="0.35" strokeLinecap="round"
            />
          </g>
        </g>
      </svg>
      </div>
    </div>
  );
});

const LogRow = memo(function LogRow({ entry, last }) {
  const kindMap = {
    INFO: { color:'text-cyan-300', label:'Info' },
    DBG:  { color:'text-slate-500', label:'Debug' },
    WARN: { color:'text-amber-300', label:'Warn' },
    ALERT:{ color:'text-red-300', label:'Alert' },
  }[entry.kind] || { color:'text-slate-400', label: entry.kind };
  return (
    <div className={`px-5 py-3 flex items-start gap-3 ${last ? '' : 'border-b'} divider`}>
      <span className="text-[11px] font-mono tabular text-slate-600 shrink-0 mt-0.5 w-16">{fmtTime(entry.t)}</span>
      <span className={`text-[10.5px] shrink-0 mt-0.5 w-10 ${kindMap.color}`}>{kindMap.label}</span>
      <span className="text-[12.5px] text-slate-300 leading-snug">{entry.msg}</span>
    </div>
  );
});

Object.assign(window, { SystemView });
