// ALERTO — Main app shell, tab routing, scenario controls
const { useState: useStateA, useEffect: useEffectA } = React;

function App() {
  // Persist active tab in URL hash so refresh keeps you in place
  const [tab, setTabState] = useStateA(() => {
    const h = (typeof window !== 'undefined' && window.location.hash || '').replace('#', '').toUpperCase();
    return ['LANDING', 'CALIBRATION','DRIVER','SYSTEM'].includes(h) ? h : 'LANDING';
  });
  const setTab = (next) => {
    setTabState(next);
    if (typeof window !== 'undefined') window.history.replaceState(null, '', `#${next.toLowerCase()}`);
  };

  // Theme — synced with the bootstrap attribute on <html>, persisted to localStorage
  const [theme, setThemeState] = useStateA(() =>
    (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || 'dark'
  );
  const setTheme = (t) => {
    setThemeState(t);
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('alerto-theme', t); } catch (e) {}
  };
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  useEffectA(() => {
    const handler = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      if (e.key === '1') setTab('CALIBRATION');
      else if (e.key === '2') setTab('DRIVER');
      else if (e.key === '3') setTab('SYSTEM');
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <ALERTOProvider>
      <div data-screen-label={`ALERTO · ${tab}`} className="h-screen overflow-hidden flex flex-col bg-slate-950 text-slate-200">
        {tab !== 'LANDING' && <TopChrome tab={tab} setTab={setTab} theme={theme} toggleTheme={toggleTheme} />}
        {tab === 'LANDING'     && <LandingView onCalibrate={() => setTab('CALIBRATION')} onSkip={() => setTab('DRIVER')} />}
        {tab === 'CALIBRATION' && <CalibrationView onComplete={() => setTab('SYSTEM')} />}
        {tab === 'DRIVER'      && <DriverView />}
        {tab === 'SYSTEM'      && <SystemView />}
      </div>
    </ALERTOProvider>
  );
}

function TopChrome({ tab, setTab, theme, toggleTheme }) {
  const { currentState, profile, scenario, setScenario } = useALERTO();
  return (
    <header className="shrink-0 px-8 flex items-center justify-between z-30 border-b border-slate-800/70 h-[var(--nav-h)] bg-[var(--header-bg)] backdrop-blur-[20px]">
      <div className="flex items-center gap-10">
        {/* Brand — wordmark only */}
        <div className="flex items-center gap-2.5">
          <Mark />
          <span className="text-[15px] font-medium tracking-tight text-slate-50">ALERTO</span>
        </div>

        {/* Tabs — text only, underline indicator */}
        <nav className="flex items-center gap-1 relative">
          <TabBtn active={tab==='LANDING'}     onClick={() => setTab('LANDING')}>Home</TabBtn>
          <TabBtn active={tab==='CALIBRATION'} onClick={() => setTab('CALIBRATION')}>Calibration</TabBtn>
          <TabBtn active={tab==='DRIVER'}      onClick={() => setTab('DRIVER')}>Driver</TabBtn>
          <TabBtn active={tab==='SYSTEM'}      onClick={() => setTab('SYSTEM')}>System</TabBtn>
        </nav>
      </div>

      <div className="flex items-center gap-5">
        <div className="text-right">
          <div className="text-[12px] text-slate-300">{profile.label}</div>
          <div className="text-[10.5px] text-slate-500 font-mono tabular">{profile.id}</div>
        </div>
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
        <StateSwitcher state={currentState} scenario={scenario} setScenario={setScenario} />
      </div>
    </header>
  );
}

// ── StateSwitcher ─────────────────────────────────────────────────
// Combines the live state indicator pill with an inline scenario
// force-control dropdown. Click the pill to open; pick a state to
// force the simulation into that classification mode.
function StateSwitcher({ state, scenario, setScenario }) {
  const [open, setOpen] = useStateA(false);

  // Close on outside click or Esc
  useEffectA(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onDoc = (e) => { if (!e.target.closest?.('[data-state-switcher]')) setOpen(false); };
    window.addEventListener('keydown', onKey);
    setTimeout(() => document.addEventListener('mousedown', onDoc), 0);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDoc);
    };
  }, [open]);

  const modes = [
    { id: 'AUTO',       label: 'Auto',        dot: 'bg-slate-400',   ring: 'ring-slate-400/20',   text: 'text-slate-300',   bg: 'hover:bg-slate-800/60' },
    { id: 'ALERT',      label: 'Alert',       dot: 'bg-emerald-400', ring: 'ring-emerald-400/20', text: 'text-emerald-300', bg: 'hover:bg-emerald-500/10' },
    { id: 'DROWSY',     label: 'Drowsy',      dot: 'bg-amber-400',   ring: 'ring-amber-400/20',   text: 'text-amber-300',   bg: 'hover:bg-amber-500/10' },
    { id: 'DISTRACTED', label: 'Distracted',  dot: 'bg-red-500',     ring: 'ring-red-400/25',     text: 'text-red-300',     bg: 'hover:bg-red-500/10' },
  ];

  const stateColors = {
    ALERT:      { dot: 'bg-emerald-400', text: 'text-emerald-300', pill: 'bg-emerald-500/[0.10] ring-1 ring-emerald-400/20' },
    DROWSY:     { dot: 'bg-amber-400',   text: 'text-amber-300',   pill: 'bg-amber-500/[0.10]   ring-1 ring-amber-400/20'  },
    DISTRACTED: { dot: 'bg-red-500',     text: 'text-red-300',     pill: 'bg-red-500/[0.12]     ring-1 ring-red-400/25'   },
  };
  const sc = stateColors[state.id] || stateColors.ALERT;
  const label = { ALERT: 'Alert', DROWSY: 'Drowsy', DISTRACTED: 'Distracted' }[state.id] ?? state.id;

  return (
    <div data-state-switcher className="relative">
      {/* Trigger pill — same visual as StatePill lg, but clickable with chevron */}
      <button
        onClick={() => setOpen(o => !o)}
        className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition cursor-pointer select-none ${sc.pill} ${sc.text}`}
        title="Switch simulation state"
      >
        {/* Animated dot */}
        <span className="relative inline-flex">
          <span className={`absolute inset-0 rounded-full ${sc.dot} pulse-ring`}></span>
          <span className={`relative w-2 h-2 rounded-full ${sc.dot}`}></span>
        </span>
        {label}
        {/* Chevron */}
        <svg viewBox="0 0 24 24" className={`w-3 h-3 opacity-50 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute right-0 top-full mt-2 w-52 surface-2 rounded-2xl shadow-2xl overflow-hidden z-50 border border-slate-800/60">
          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-slate-800/60">
            <div className="text-[11px] text-slate-400 font-medium">Simulation mode</div>
            <div className="text-[10px] text-slate-600 mt-0.5">Forces classification output</div>
          </div>
          {/* Options */}
          <div className="p-1.5 flex flex-col gap-0.5">
            {modes.map(m => (
              <button
                key={m.id}
                onClick={() => { setScenario(m.id); setOpen(false); }}
                className={`flex items-center gap-3 w-full text-left px-3 py-2 rounded-xl transition text-[13px] ${
                  scenario === m.id
                    ? `${m.text} bg-slate-800/80`
                    : `text-slate-400 ${m.bg}`
                }`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${m.dot} ${scenario === m.id ? `ring-2 ${m.ring}` : ''}`}></span>
                <span className="flex-1">{m.label}</span>
                {scenario === m.id && (
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-cyan-400 shrink-0">
                    <path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ThemeToggle({ theme, onToggle }) {
  const isLight = theme === 'light';
  return (
    <button
      onClick={onToggle}
      aria-label={`Switch to ${isLight ? 'dark' : 'light'} mode`}
      title={`Switch to ${isLight ? 'dark' : 'light'} mode`}
      className="w-9 h-9 rounded-full hover:bg-slate-900 text-slate-400 hover:text-slate-200 flex items-center justify-center transition border border-slate-800"
    >
      {isLight ? (
        <svg viewBox="0 0 24 24" className="w-4 h-4">
          <path d="M21 12.5A9 9 0 1111.5 3a7 7 0 009.5 9.5z" fill="currentColor" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-4 h-4">
          <circle cx="12" cy="12" r="4" fill="currentColor" />
          {[0,1,2,3,4,5,6,7].map(i => {
            const a = (i/8) * Math.PI * 2;
            const x1 = 12 + Math.cos(a) * 7;
            const y1 = 12 + Math.sin(a) * 7;
            const x2 = 12 + Math.cos(a) * 9.5;
            const y2 = 12 + Math.sin(a) * 9.5;
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />;
          })}
        </svg>
      )}
    </button>
  );
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="w-6 h-6">
      <circle cx="16" cy="16" r="11" fill="none" stroke="#52525b" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="3.5" fill="#22d3ee" />
    </svg>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
