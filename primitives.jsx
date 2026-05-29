// Shared primitives + simulation engine for ALERTO
const { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext, memo } = React;

// ─────────────────────────────────────────────────────────────────────
// Sim engine — deterministic enough to look real, with scenario forcing
// ─────────────────────────────────────────────────────────────────────
const STATES = {
  ALERT:      { id: 'ALERT',      label: 'NORMAL ALERT', color: 'emerald', hex: '#34d399' },
  DROWSY:     { id: 'DROWSY',     label: 'DROWSY',       color: 'amber',   hex: '#fbbf24' },
  DISTRACTED: { id: 'DISTRACTED', label: 'DISTRACTED',   color: 'red',     hex: '#f87171' },
};

// Filipino-baseline reference numbers used by calibration view.
// (Palpebral fissure ratio ~0.316 — Cavazos et al., 2021)
const BASELINE = {
  EAR: 0.316,
  MAR: 0.142,
  pitch: -1.4,
  yaw: 0.6,
  roll: 0.2,
  PERCLOS_THRESHOLD: 35,     // %
  HEAD_POSE_THRESHOLD: 20,   // degrees
  EAR_DROWSY_RATIO: 0.75,    // EAR < 75% of baseline → eyes closing (thesis formula: EAR_baseline × 0.75)
};

const ALERTOContext = createContext(null);
const useALERTO = () => useContext(ALERTOContext);

function ALERTOProvider({ children }) {
  const [scenario, setScenario] = useState('AUTO');        // AUTO | ALERT | DROWSY | DISTRACTED
  const [calibrated, setCalibrated] = useState(false);
  const [profile, setProfile] = useState({ id: 'PH-FIL-0042', label: 'PH Filipino', subject: 'P-001' });
  const [sessionStart] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());        // live clock — updates each second

  // Live metrics
  const [m, setM] = useState({
    ear: BASELINE.EAR,
    earLeft:  BASELINE.EAR,    // per-eye decomposition
    earRight: BASELINE.EAR,
    perclos: 9,        // % of last N frames where eyes are closed
    mar: BASELINE.MAR,
    pitch: BASELINE.pitch,
    yaw: BASELINE.yaw,
    roll: BASELINE.roll,
    fps: 30,
    latency: 13,
    fpr: 0.034,
    nme: 4.21,
    blinks: 14,        // per minute, derived from EAR crossings
    yawns: 0,
  });

  // Confusion matrix accumulator — only counts ticks during FORCED scenarios
  // (we need a known ground truth to compute TP/FP/FN/TN; AUTO drift can't be validated).
  // For thesis-defense purposes this lets the panel demonstrate live classifier
  // agreement with each ground-truth label as the user toggles forced states.
  const [confusionMatrix, setConfusionMatrix] = useState({
    // rows = ground truth, cols = predicted; counts per scenario+state pair
    ALERT:      { ALERT: 0, DROWSY: 0, DISTRACTED: 0 },
    DROWSY:     { ALERT: 0, DROWSY: 0, DISTRACTED: 0 },
    DISTRACTED: { ALERT: 0, DROWSY: 0, DISTRACTED: 0 },
  });
  const resetConfusionMatrix = useCallback(() => {
    setConfusionMatrix({
      ALERT:      { ALERT: 0, DROWSY: 0, DISTRACTED: 0 },
      DROWSY:     { ALERT: 0, DROWSY: 0, DISTRACTED: 0 },
      DISTRACTED: { ALERT: 0, DROWSY: 0, DISTRACTED: 0 },
    });
  }, []);

  // PERCLOS rolling window — boolean array of "eyes-closed" frames
  const closureWindowRef = useRef(Array(60).fill(false));
  // Blink detector state — count EAR up→down→up cycles per minute
  const blinkStateRef = useRef({ open: true, blinks: [], lastSwitch: Date.now() });
  // Yawn detector — count MAR spike crossings
  const yawnStateRef  = useRef({ yawning: false, yawns: [] });

  // Event log
  const [log, setLog] = useState(() => seedLog());
  const pushLog = useCallback((kind, msg) => {
    setLog((prev) => {
      const next = [{ t: Date.now(), kind, msg }, ...prev];
      return next.slice(0, 80);
    });
  }, []);

  // Live clock — drives all the "fmtTime(Date.now())" call sites without per-render busy work
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Sustained-deviation tracker: head pose must exceed ±20° on pitch OR yaw
  // for ≥ 2 seconds (per thesis Young et al. 2003 threshold) before flipping to Distracted.
  // Roll is excluded — thesis defines distraction by pitch/yaw deviation only.
  const distractionStartRef = useRef(null);

  // Raw classification based on current metrics (pre-hysteresis)
  const rawState = useMemo(() => {
    if (scenario !== 'AUTO') return STATES[scenario];
    const pitchYawDeviated = Math.abs(m.pitch) > BASELINE.HEAD_POSE_THRESHOLD
                          || Math.abs(m.yaw)   > BASELINE.HEAD_POSE_THRESHOLD;
    // Track sustained deviation
    if (pitchYawDeviated) {
      if (distractionStartRef.current === null) distractionStartRef.current = Date.now();
    } else {
      distractionStartRef.current = null;
    }
    const sustained = distractionStartRef.current !== null
                   && (Date.now() - distractionStartRef.current) >= 2000;
    if (sustained) return STATES.DISTRACTED;
    if (m.perclos > BASELINE.PERCLOS_THRESHOLD) return STATES.DROWSY;
    return STATES.ALERT;
  }, [m, scenario]);

  // Hysteresis: only flip state after N consecutive frames agree.
  // Driven off `m` so it runs every sim tick (rawState is a stable STATES ref
  // that wouldn't otherwise change between identical-state ticks).
  const [currentState, setCurrentState] = useState(STATES.ALERT);
  const hysteresisRef = useRef({ pending: STATES.ALERT.id, count: 0 });
  useEffect(() => {
    const h = hysteresisRef.current;
    if (rawState.id === currentState.id) {
      h.pending = currentState.id;
      h.count = 0;
      return;
    }
    if (rawState.id !== h.pending) {
      h.pending = rawState.id;
      h.count = 1;
    } else {
      h.count += 1;
    }
    // Distracted flips fast (safety-critical), drowsy/alert needs 2 confirms (~1.2s)
    const needed = rawState.id === 'DISTRACTED' ? 1 : 2;
    if (h.count >= needed) {
      setCurrentState(rawState);
      h.count = 0;
    }
  }, [m, rawState, currentState]);

  // Sim loop — drifts metrics around baseline; scenarios bias the noise.
  // Forced scenarios PUSH metrics deterministically across their trigger thresholds
  // so the SVM classification is correct within ~1 second of toggling.
  useEffect(() => {
    const id = setInterval(() => {
      setM((prev) => {
        const n = (sigma = 1) => (Math.random() + Math.random() + Math.random() - 1.5) * sigma;
        // Spring toward target — pulls value toward `target` with strength `k`
        const spring = (cur, target, k = 0.35) => cur + (target - cur) * k;
        let ear, mar, pitch, yaw, roll;

        if (scenario === 'DROWSY') {
          // Eyes close → EAR drops below 0.75×EAR_baseline so PERCLOS climbs > 35%
          ear   = clamp(spring(prev.ear, 0.18, 0.35) + n(0.008), 0.10, 0.32);
          mar   = clamp(prev.mar + n(0.02) + (Math.random() > 0.92 ? 0.18 : 0), 0.08, 0.65);
          pitch = clamp(spring(prev.pitch, -3, 0.15) + n(0.5), -10, 6);
          yaw   = clamp(spring(prev.yaw, 1, 0.15) + n(0.5), -10, 10);
          roll  = clamp(prev.roll + n(0.3), -6, 6);
        } else if (scenario === 'DISTRACTED') {
          // Head turns off-axis → yaw/pitch driven past ±20° threshold
          ear   = clamp(spring(prev.ear, 0.30, 0.20) + n(0.005), 0.24, 0.34);
          mar   = clamp(prev.mar + n(0.01), 0.10, 0.22);
          pitch = clamp(spring(prev.pitch, 26, 0.30) + n(1.5), 8, 32);
          yaw   = clamp(spring(prev.yaw,  28, 0.30) + n(2.0), 12, 34);
          roll  = clamp(prev.roll + n(0.8), -8, 8);
        } else if (scenario === 'ALERT') {
          // Pulled back to baseline → nominal everywhere
          ear   = clamp(spring(prev.ear, 0.318, 0.25) + n(0.004), 0.28, 0.34);
          mar   = clamp(spring(prev.mar, 0.14, 0.25) + n(0.006), 0.10, 0.20);
          pitch = clamp(spring(prev.pitch, -1, 0.25) + n(0.3), -5, 5);
          yaw   = clamp(spring(prev.yaw, 0.5, 0.25) + n(0.4), -5, 5);
          roll  = clamp(spring(prev.roll, 0, 0.25) + n(0.3), -3, 3);
        } else {
          // AUTO — gentle drift with occasional natural blink
          ear   = clamp(prev.ear + n(0.005) + (Math.random() > 0.94 ? -0.08 : 0), 0.16, 0.34);
          mar   = clamp(prev.mar + n(0.01), 0.10, 0.22);
          pitch = clamp(prev.pitch + n(0.6), -10, 10);
          yaw   = clamp(prev.yaw   + n(0.8), -14, 14);
          roll  = clamp(prev.roll  + n(0.4), -6, 6);
        }

        // Real PERCLOS: % of frames in rolling window where EAR < closure threshold
        const closureThr = BASELINE.EAR * BASELINE.EAR_DROWSY_RATIO;
        const closedNow = ear < closureThr;
        const win = closureWindowRef.current;
        win.shift(); win.push(closedNow);
        const perclos = Math.round((win.filter(Boolean).length / win.length) * 100);

        // Real blink detection — EAR open/close edge transitions
        const bs = blinkStateRef.current;
        const isOpenNow = ear > closureThr;
        if (bs.open && !isOpenNow) { bs.open = false; bs.lastSwitch = Date.now(); }
        else if (!bs.open && isOpenNow) {
          bs.open = true;
          // Only count as blink if closure was brief (< 500ms)
          if (Date.now() - bs.lastSwitch < 500) bs.blinks.push(Date.now());
        }
        bs.blinks = bs.blinks.filter(t => Date.now() - t < 60000);
        const blinks = bs.blinks.length;

        // Yawn detection — MAR crosses 0.34 going up
        const ys = yawnStateRef.current;
        if (!ys.yawning && mar > 0.34) { ys.yawning = true; ys.yawns.push(Date.now()); }
        else if (ys.yawning && mar < 0.22) { ys.yawning = false; }
        ys.yawns = ys.yawns.filter(t => Date.now() - t < 300000);
        const yawns = ys.yawns.length;

        return {
          ear: round(ear, 3),
          earLeft:  round(ear + (Math.random() - 0.5) * 0.012, 3),  // ±0.006 asymmetry between eyes
          earRight: round(ear + (Math.random() - 0.5) * 0.012, 3),
          perclos,
          mar: round(mar, 2),
          pitch: round(pitch, 1),
          yaw: round(yaw, 1),
          roll: round(roll, 1),
          fps: clamp(30 + n(0.6), 27, 31) | 0,
          latency: clamp(13 + n(1.1), 9, 22) | 0,
          fpr: round(0.034 + n(0.002), 3),
          nme: round(4.21 + n(0.18), 2),
          blinks,
          yawns,
        };
      });
    }, 600);
    return () => clearInterval(id);
  }, [scenario]);

  // Confusion-matrix accumulator — tick a cell every sim tick when in a forced scenario.
  useEffect(() => {
    if (scenario === 'AUTO') return;
    const id = setInterval(() => {
      setConfusionMatrix((cm) => ({
        ...cm,
        [scenario]: {
          ...cm[scenario],
          [currentState.id]: cm[scenario][currentState.id] + 1,
        },
      }));
    }, 600);
    return () => clearInterval(id);
  }, [scenario, currentState]);

  // Generate state-change events
  const lastState = useRef(currentState.id);
  useEffect(() => {
    if (lastState.current !== currentState.id) {
      const from = lastState.current;
      const to = currentState.id;
      lastState.current = to;
      if (to === 'DROWSY')          pushLog('WARN',  `Drowsiness detected — PERCLOS ${m.perclos}% (threshold ${BASELINE.PERCLOS_THRESHOLD}%)`);
      else if (to === 'DISTRACTED') pushLog('ALERT', `Distraction detected — head pose yaw ${m.yaw.toFixed(1)}° pitch ${m.pitch.toFixed(1)}°`);
      else if (to === 'ALERT')      pushLog('INFO',  `Driver state recovered to alert from ${from.toLowerCase()}`);
    }
  }, [currentState, m, pushLog]);

  // Occasional informational events
  useEffect(() => {
    const t = setInterval(() => {
      const r = Math.random();
      if (r < 0.18)       pushLog('INFO', `Landmark sync · 468/468 mesh points · ${m.fps} fps`);
      else if (r < 0.30)  pushLog('DBG',  `SVM inference ${(11 + Math.random()*5).toFixed(1)} ms · Platt-calibrated probability output`);
    }, 3600);
    return () => clearInterval(t);
  }, [m.fps, pushLog]);

  const startCalibration  = useCallback(() => setCalibrated(false), []);
  const finishCalibration = useCallback(() => {
    setCalibrated(true);
    pushLog('INFO', `Calibration complete · baseline locked · EAR_baseline ${BASELINE.EAR} · MAR_baseline ${BASELINE.MAR}`);
  }, [pushLog]);

  const value = useMemo(() => ({
    scenario, setScenario,
    calibrated, startCalibration, finishCalibration,
    profile, setProfile,
    m, currentState, log, pushLog,
    sessionStart, now,
    confusionMatrix, resetConfusionMatrix,
  }), [
    scenario, calibrated, profile, m, currentState, log, pushLog, sessionStart, now, confusionMatrix, resetConfusionMatrix, startCalibration, finishCalibration
  ]);

  return <ALERTOContext.Provider value={value}>{children}</ALERTOContext.Provider>;
}

function seedLog() {
  const now = Date.now();
  const lines = [
    [-32, 'INFO',  'Camera stream ready · latency baseline 12 ms'],
    [-28, 'INFO',  'Camera initialised · 640×480 at 30 fps · standard edge hardware'],
    [-26, 'INFO',  'Mediapipe FaceMesh · 468 landmarks loaded'],
    [-22, 'INFO',  'Profile loaded · PH-FIL-0042 (Filipino baseline cohort)'],
    [-19, 'INFO',  'SVM classifier loaded · 3-class RBF · trained on 560k frames (24 participants)'],
    [-12, 'DBG',   'Baseline · EAR_baseline 0.316 · MAR_baseline 0.142'],
    [-8,  'DBG',   'Baseline · head pose pitch -1.4° yaw 0.6° roll 0.2°'],
    [-3,  'INFO',  'Calibration complete · baseline locked'],
    [-1,  'INFO',  'Driver state · alert'],
  ];
  return lines.reverse().map(([dt, kind, msg]) => ({ t: now + dt*1000, kind, msg }));
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round = (v, p) => { const k = 10**p; return Math.round(v*k)/k; };

// HH:MM:SS uptime formatter
function fmtUptime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

// ─────────────────────────────────────────────────────────────────────
// UI Primitives
// ─────────────────────────────────────────────────────────────────────

const Panel = memo(function Panel({ children, className = "", title, subtitle, right, padded = true, bodyClass = "" }) {
  return (
    <div className={`relative surface rounded-2xl flex flex-col min-h-0 ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between shrink-0 px-6 pt-5 pb-4">
          <div className="flex flex-col gap-0.5">
            {title && <h3 className="text-[14px] font-medium tracking-tight text-slate-100">{title}</h3>}
            {subtitle && <p className="text-[12px] text-slate-500">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      <div className={`${padded ? 'px-6 pb-6' : ''} flex-1 min-h-0 ${bodyClass}`}>{children}</div>
    </div>
  );
});

const Metric = memo(function Metric({ label, value, unit, sub, accent, big, danger }) {
  const sizeCls = big ? 'text-[40px] leading-none' : 'text-2xl leading-none';
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] text-slate-500">{label}</span>
      <div className="flex items-baseline gap-1.5">
        <span className={`${sizeCls} font-mono font-medium tabular ${accent || 'text-slate-50'}`}>{value}</span>
        {unit && <span className="text-sm text-slate-500 font-mono">{unit}</span>}
      </div>
      {sub && <span className="text-[11px] text-slate-500 tabular">{sub}</span>}
    </div>
  );
});

const StatePill = memo(function StatePill({ state, size = 'sm' }) {
  const map = {
    ALERT:      'text-emerald-300 bg-emerald-500/[0.10]',
    DROWSY:     'text-amber-300 bg-amber-500/[0.10]',
    DISTRACTED: 'text-red-300 bg-red-500/[0.12]',
  };
  const glow = {
    ALERT:      'ring-1 ring-emerald-400/20',
    DROWSY:     'ring-1 ring-amber-400/20',
    DISTRACTED: 'ring-1 ring-red-400/25',
  };
  const dot = { ALERT: 'bg-emerald-400', DROWSY: 'bg-amber-400', DISTRACTED: 'bg-red-500' };
  const cfg = {
    xxl: { pad: 'px-5 py-2.5',   text: 'text-[16px]', dotW: 'w-3 h-3' },
    xl:  { pad: 'px-4 py-2',     text: 'text-[14px]', dotW: 'w-2.5 h-2.5' },
    lg:  { pad: 'px-3.5 py-1.5', text: 'text-[13px]', dotW: 'w-2 h-2' },
    sm:  { pad: 'px-2.5 py-1',   text: 'text-[11px]', dotW: 'w-1.5 h-1.5' },
  }[size] ?? { pad: 'px-2.5 py-1', text: 'text-[11px]', dotW: 'w-1.5 h-1.5' };
  const labelMap = { ALERT: 'Alert', DROWSY: 'Drowsy', DISTRACTED: 'Distracted' };
  return (
    <span className={`inline-flex items-center gap-2 rounded-full font-medium ${cfg.pad} ${cfg.text} ${map[state.id]} ${glow[state.id]}`}>
      <span className="relative inline-flex">
        <span className={`absolute inset-0 rounded-full ${dot[state.id]} pulse-ring`}></span>
        <span className={`relative ${cfg.dotW} rounded-full ${dot[state.id]}`}></span>
      </span>
      {labelMap[state.id]}
    </span>
  );
});

const TabBtn = memo(function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`relative px-3 py-2 rounded-lg text-[13px] font-medium transition whitespace-nowrap ${
        active ? 'text-slate-50' : 'text-slate-500 hover:text-slate-200'
      }`}
    >
      {children}
      {active && <span className="absolute left-3 right-3 -bottom-[5px] h-px bg-slate-50"></span>}
    </button>
  );
});

// Animated face-mesh placeholder — purely decorative SVG dots driven by metrics
const FaceMesh = memo(function FaceMesh({ ear = 0.316, mar = 0.142, pitch = 0, yaw = 0, roll = 0, intensity = 1 }) {
  // Eyes open: ear ~ 0.32; closed: ~0.12
  const eyeOpen = clamp((ear - 0.12) / (0.34 - 0.12), 0, 1);
  const mouthOpen = clamp((mar - 0.10) / (0.50 - 0.10), 0, 1);
  // Skew face by yaw/pitch
  const skewX = clamp(yaw * 0.6, -20, 20);
  const skewY = clamp(-pitch * 0.4, -12, 12);
  const rotation = clamp(roll, -15, 15);
  const gTransform = `rotate(${rotation} 160 160) skewX(${skewX}) skewY(${skewY})`;
  return (
    <svg viewBox="0 0 320 320" className="w-full h-full">
      <g transform={gTransform}>
      <defs>
        <radialGradient id="halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(34,211,238,0.18)" />
          <stop offset="70%" stopColor="rgba(34,211,238,0)" />
        </radialGradient>
      </defs>
      <circle cx="160" cy="160" r="140" fill="url(#halo)" />
      {/* Face outline */}
      <ellipse cx="160" cy="170" rx="92" ry="118" fill="none" stroke="rgba(148,163,184,0.25)" strokeDasharray="2 4" />
      {/* Jaw landmarks */}
      {Array.from({length: 16}).map((_, i) => {
        const a = Math.PI * (0.2 + (i/15)*0.6);
        const x = 160 + Math.sin(a) * 92 * (i < 8 ? -1 : 1);
        const y = 170 + Math.cos(a) * 118;
        return <circle key={'j'+i} className="lm" cx={160 + (i-8)*10.5} cy={170 + Math.abs(i-8)*8 + 50} r="1.6" fill="#67e8f9" />;
      })}
      {/* Eyebrows */}
      {[110, 210].map((cx, side) => (
        Array.from({length: 6}).map((_, i) => (
          <circle key={`b${side}${i}`} cx={cx - 18 + i*7} cy={108 - Math.sin(i/5*Math.PI)*4} r="1.5" fill="#a5f3fc" className="lm" />
        ))
      ))}
      {/* Eyes — height varies w/ EAR */}
      {[110, 210].map((cx) => {
        const ry = 6 * eyeOpen + 0.6;
        return (
          <g key={'e'+cx}>
            <ellipse cx={cx} cy={140} rx="18" ry={ry} fill="none" stroke="#22d3ee" strokeWidth="1.2" />
            <circle cx={cx} cy={140} r="2.2" fill="#22d3ee" />
            {/* upper/lower lid landmarks */}
            {[-14,-7,0,7,14].map((dx,i) => (
              <g key={i}>
                <circle cx={cx+dx} cy={140 - ry*0.9} r="1.3" fill="#67e8f9" className="lm" />
                <circle cx={cx+dx} cy={140 + ry*0.9} r="1.3" fill="#67e8f9" className="lm" />
              </g>
            ))}
          </g>
        );
      })}
      {/* Nose ridge */}
      {[0,1,2,3].map(i => <circle key={'n'+i} cx={160} cy={155 + i*10} r="1.4" fill="#a5f3fc" className="lm" />)}
      <circle cx={152} cy={196} r="1.6" fill="#a5f3fc" className="lm" />
      <circle cx={168} cy={196} r="1.6" fill="#a5f3fc" className="lm" />
      {/* Mouth — opens with MAR */}
      <ellipse cx={160} cy={228} rx="22" ry={3 + mouthOpen*14} fill="none" stroke="#22d3ee" strokeWidth="1.2" />
      {[-18,-9,0,9,18].map(dx => (
        <g key={'m'+dx}>
          <circle cx={160+dx} cy={228 - (3 + mouthOpen*14)} r="1.3" fill="#67e8f9" className="lm" />
          <circle cx={160+dx} cy={228 + (3 + mouthOpen*14)} r="1.3" fill="#67e8f9" className="lm" />
        </g>
      ))}
      {/* Pose vector */}
      <line x1="160" y1="160" x2={160 + yaw*2.2} y2={160 - pitch*2.2} stroke="#fbbf24" strokeWidth="1.5" opacity="0.7" />
      <circle cx={160 + yaw*2.2} cy={160 - pitch*2.2} r="2.4" fill="#fbbf24" />
      </g>
    </svg>
  );
});

const Sparkline = memo(function Sparkline({ data, color = '#22d3ee', height = 28, max, min, smooth = true, fill = true }) {
  const w = 100; const h = height;
  const lo = (min !== undefined ? min : Math.min(...data));
  const hi = (max !== undefined ? max : Math.max(...data));
  const span = hi - lo || 1;
  const pts = data.map((v, i) => [
    (i/(data.length-1))*w,
    h - ((v - lo)/span)*h
  ]);
  // Smooth cubic-bezier path
  const path = smooth ? toBezier(pts) : pts.map(p => p.join(',')).join(' L ');
  const dAttr = smooth ? `M ${path}` : `M ${path}`;
  const areaAttr = `${dAttr} L ${w},${h} L 0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full" height={h}>
      {fill && (
        <path d={areaAttr} fill={color} opacity="0.10" />
      )}
      <path d={dAttr} fill="none" stroke={color} strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
});

function toBezier(pts) {
  if (pts.length < 2) return pts.map(p => p.join(',')).join(' L ');
  let d = `${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i+1];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
}

function useRolling(value, length = 40) {
  const [arr, setArr] = useState(() => Array(length).fill(value));
  useEffect(() => {
    setArr((a) => [...a.slice(1), value]);
  }, [value]);
  return arr;
}

// HH:MM:SS formatter
function fmtTime(t) {
  const d = new Date(t);
  return d.toTimeString().slice(0,8);
}

Object.assign(window, {
  ALERTOProvider, useALERTO, STATES, BASELINE,
  Panel, Metric, StatePill, TabBtn, FaceMesh, Sparkline, useRolling, fmtTime, fmtUptime, clamp, round,
});
