// Calibration View — clean, friendly, single-card setup
const { useState: useStateC, useEffect: useEffectC, useRef: useRefC, memo } = React;

function CalibrationView({ onComplete }) {
  const { finishCalibration, startCalibration, pushLog, profile, calibrated } = useALERTO();
  const TOTAL = 10;
  const [t, setT] = useStateC(TOTAL);
  // If we land here already calibrated, show summary instead of re-running
  const [phase, setPhase] = useStateC(calibrated ? 'SUMMARY' : 'IDLE'); // IDLE → ARMED → CAPTURING → LOCKED → SUMMARY
  const [progress, setProgress] = useStateC(calibrated ? 100 : 0);
  const startedRef = useRefC(false);

  useEffectC(() => {
    if (phase !== 'ARMED') return;
    const id = setTimeout(() => {
      setPhase('CAPTURING');
      pushLog('INFO', `Calibration started · acquiring baseline for ${profile.label}`);
    }, 700);
    return () => clearTimeout(id);
  }, [phase, profile.label, pushLog]);

  useEffectC(() => {
    if (phase !== 'CAPTURING') return;
    if (startedRef.current) return;
    startedRef.current = true;
    const start = Date.now();
    const id = setInterval(() => {
      const elapsed = (Date.now() - start) / 1000;
      const remaining = Math.max(0, TOTAL - elapsed);
      setT(remaining);
      setProgress(Math.min(100, (elapsed / TOTAL) * 100));
      if (elapsed >= TOTAL) {
        clearInterval(id);
        setPhase('LOCKED');
        finishCalibration();
        // After lock animation settles, show summary card (with continue button)
        setTimeout(() => setPhase('SUMMARY'), 1600);
      }
    }, 50);
    return () => clearInterval(id);
  }, [phase, finishCalibration]);

  const recalibrate = () => {
    startCalibration();
    startedRef.current = false;
    setProgress(0);
    setT(TOTAL);
    setPhase('IDLE');
  };

  const earNow = phase === 'LOCKED' || phase === 'SUMMARY'
    ? BASELINE.EAR
    : round(BASELINE.EAR + (Math.random()-0.5)*0.04 * (1 - progress/100), 3);
  const marNow = phase === 'LOCKED' || phase === 'SUMMARY'
    ? BASELINE.MAR
    : round(BASELINE.MAR + (Math.random()-0.5)*0.05 * (1 - progress/100), 3);

  const headline =
    phase === 'IDLE'      ? "System Calibration" :
    phase === 'ARMED'     ? "Getting ready" :
    phase === 'CAPTURING' ? "Hold still" :
    phase === 'LOCKED'    ? "All set" :
                            "Baseline locked";
  const sub =
    phase === 'IDLE'      ? "Review the instructions below. When ready, assume your normal driving posture and begin." :
    phase === 'ARMED'     ? "Warming up the camera and preparing your baseline." :
    phase === 'CAPTURING' ? "Look directly at the camera with a neutral expression." :
    phase === 'LOCKED'    ? "Personalized baseline locked — loading the dashboard." :
                            `${profile.label} baseline is active. Continue to monitoring, or recalibrate if your driving posture has changed.`;

  // Ring math
  const R = 96;
  const C = 2 * Math.PI * R;
  const dash = phase === 'LOCKED' ? C : C * (progress / 100);

  return (
    <div className="stage px-10 py-6">
      <div className="flex-1 w-full grid grid-cols-12 gap-10 min-h-0">

        {/* Left: friendly copy + steps OR continue actions */}
        <div className="col-span-5 flex flex-col justify-center gap-8 py-4">
          <div>
            <span className="inline-flex items-center gap-2 text-[12px] text-slate-500 mb-4">
              <span className={`w-1 h-1 rounded-full ${phase === 'SUMMARY' ? 'bg-emerald-400' : 'bg-cyan-400'}`}></span>
              {phase === 'SUMMARY' ? 'Baseline locked' : 'Calibration'}
            </span>
            <h1 className="text-[52px] font-medium tracking-tight text-slate-50 leading-[1.05]">{headline}.</h1>
            <p className="text-slate-400 mt-4 text-[17px] leading-relaxed">{sub}</p>
          </div>

          {phase === 'SUMMARY' ? (
            <>
              {/* Baseline summary list */}
              <dl className="grid grid-cols-2 gap-x-8 gap-y-5">
                <BL k="EAR_baseline"   v={BASELINE.EAR.toFixed(3)} />
                <BL k="MAR_baseline"   v={BASELINE.MAR.toFixed(3)} />
                <BL k="Pitch_baseline" v={`${BASELINE.pitch}°`} />
                <BL k="Yaw_baseline"   v={`${BASELINE.yaw}°`} />
                <BL k="Roll_baseline"  v={`${BASELINE.roll}°`} />
                <BL k="Drowsy threshold" v={`EAR_baseline × 0.75 = ${(BASELINE.EAR*0.75).toFixed(3)}`} />
                <BL k="PERCLOS threshold" v="35% over 60-frame window" />
                <BL k="Distraction threshold" v="|Pitch| or |Yaw| > 20°, sustained ≥ 2s" />
              </dl>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => onComplete && onComplete()}
                  className="px-6 py-3 rounded-full bg-slate-50 text-slate-900 text-[14px] font-medium hover:bg-white transition flex items-center gap-2"
                >
                  Continue to monitoring
                  <svg viewBox="0 0 24 24" className="w-4 h-4">
                    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  onClick={recalibrate}
                  className="px-5 py-3 rounded-full text-slate-400 hover:text-slate-200 text-[14px] font-medium transition"
                >
                  Recalibrate
                </button>
              </div>
            </>
          ) : (
            <>
              <ul className="space-y-4 mb-6">
                <Tip text="Look directly at the camera" />
                <Tip text="Keep a neutral, relaxed expression" />
                <Tip text="Sit in your normal driving posture" />
              </ul>

              <p className="text-[14px] text-slate-500 leading-relaxed mb-8">
                ALERTO learns <span className="text-slate-200">your</span> resting eyes, mouth and head pose — so it can tell when you're actually drowsy, not when a generic model thinks you are.
              </p>

              {phase === 'IDLE' && (
                <div>
                  <button
                    onClick={() => setPhase('ARMED')}
                    className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-[15px] transition-colors shadow-[0_0_20px_-5px_rgba(34,211,238,0.4)]"
                  >
                    Start Calibration
                    <svg viewBox="0 0 24 24" className="w-5 h-5"><path d="M5 12h14M12 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: camera + ring — fills full column height */}
        <div className="col-span-7 flex flex-col gap-4 min-h-0">
          <div className="relative flex-1 monitor rounded-3xl overflow-hidden min-h-0">
            {/* Face mesh */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className={`${phase === 'SUMMARY' ? 'w-[88%]' : 'w-[78%]'} aspect-square opacity-90`}>
                <FaceMesh ear={earNow} mar={marNow} pitch={0} yaw={0} roll={0} />
              </div>
            </div>

            {/* Subtle vignette */}
            <div className="absolute inset-0 pointer-events-none vignette"></div>

            {phase === 'SUMMARY' ? (
              <>
                {/* Top-left: locked badge */}
                <div className="absolute top-5 left-5 inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/[0.12] text-[11px] text-emerald-300">
                  <svg viewBox="0 0 24 24" className="w-3 h-3"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  Baseline locked
                </div>
                {/* Top-right: tiny session timestamp */}
                <div className="absolute top-5 right-5 text-[10.5px] text-slate-500 font-mono tabular">
                  {fmtTime(Date.now())}
                </div>
                {/* Bottom: live values strip */}
                <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-4">
                    <span className="text-slate-500">EAR <span className="text-slate-200 font-mono tabular">{earNow.toFixed(3)}</span></span>
                    <span className="text-slate-500">MAR <span className="text-slate-200 font-mono tabular">{marNow.toFixed(3)}</span></span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <span className="relative inline-flex">
                      <span className="absolute inset-0 rounded-full bg-emerald-400 pulse-ring"></span>
                      <span className="relative w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    </span>
                    Steady
                  </span>
                </div>
              </>
            ) : (
              /* Ring + counter centered — only during ARMED/CAPTURING/LOCKED */
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="relative w-[260px] h-[260px]">
                  <svg viewBox="0 0 220 220" className="absolute inset-0 -rotate-90">
                    <circle cx="110" cy="110" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
                    <circle cx="110" cy="110" r={R} fill="none"
                      stroke={phase === 'LOCKED' ? '#34d399' : '#22d3ee'}
                      strokeWidth="3"
                      strokeDasharray={`${dash} ${C}`}
                      strokeLinecap="round"
                      className="ring-transition"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    {phase === 'LOCKED' ? (
                      <>
                        <svg viewBox="0 0 24 24" className="w-14 h-14 text-emerald-400">
                          <path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className="text-[12px] text-emerald-300 mt-3">Baseline locked</span>
                      </>
                    ) : (
                      <>
                        <span className="text-6xl font-mono font-medium tabular text-slate-50">
                          {phase === 'IDLE' ? '--' : Math.ceil(t)}
                        </span>
                        <span className="text-[11px] text-slate-500 mt-3">
                          {phase === 'IDLE' ? 'Awaiting start' : phase === 'ARMED' ? 'Starting…' : 'seconds remaining'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Status row */}
          <div className="flex items-center gap-3 text-[12px] text-slate-500 shrink-0 pb-1">
            <span>Profile <span className="text-slate-300">{profile.label}</span></span>
            <span className="text-slate-700">·</span>
            <span>Subject <span className="text-slate-300 font-mono">{profile.subject}</span></span>
            {phase === 'SUMMARY' && (
              <>
                <span className="text-slate-700">·</span>
                <span>Locked <span className="text-slate-300">today</span></span>
              </>
            )}
          </div>
        </div>

      </div>
    </div>
  );

}

const Tip = memo(function Tip({ text }) {
  return (
    <li className="flex items-center gap-3">
      <span className="w-5 h-5 rounded-full surface-2 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" className="w-3 h-3 text-cyan-400">
          <path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-[14px] text-slate-300">{text}</span>
    </li>
  );
});

const BL = memo(function BL({ k, v }) {
  return (
    <dl className="flex flex-col">
      <dt className="text-[11px] text-slate-500">{k}</dt>
      <dd className="text-[15px] font-mono tabular text-slate-100 mt-0.5">{v}</dd>
    </dl>
  );
});

Object.assign(window, { CalibrationView });
