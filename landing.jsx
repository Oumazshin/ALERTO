function LandingView({ onCalibrate, onSkip }) {
  const { useEffect: useEffectA, useState: useStateA } = React;
  const [mounted, setMounted] = useStateA(false);

  useEffectA(() => {
    setMounted(true);
  }, []);

  return (
    <div className="flex-1 flex flex-col items-center justify-center relative overflow-hidden bg-slate-950 text-slate-200">
      {/* Background decorations - ultra minimal */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        {/* Subtle top glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-cyan-500/5 blur-[120px] rounded-full mix-blend-screen pointer-events-none"></div>
      </div>

      {/* Main Content */}
      <div className={`relative z-10 flex flex-col items-center justify-center max-w-3xl mx-auto px-6 text-center transition-all duration-1000 ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
        
        {/* Minimal Text */}
        <div className="space-y-6 mb-12 flex flex-col items-center">
          <svg viewBox="0 0 32 32" className="w-16 h-16 mb-2">
            <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" className="text-slate-600 dark:text-slate-500" strokeWidth="1.5" />
            <circle cx="16" cy="16" r="3.5" fill="#22d3ee" />
          </svg>
          <h1 className="text-5xl md:text-6xl font-medium tracking-tight text-slate-50">
            ALERTO
          </h1>
          <p className="text-lg md:text-xl text-slate-400 font-light max-w-xl leading-relaxed mx-auto">
            Adaptive driver monitoring system with real-time biometric tracking and spatial classification.
          </p>
        </div>

        {/* Minimal Actions */}
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <button
            onClick={onCalibrate}
            className="px-8 py-3.5 bg-slate-100 hover:bg-white text-slate-900 rounded-full font-medium text-[15px] transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 focus:ring-offset-slate-950"
          >
            Calibrate System
          </button>

          <button
            onClick={onSkip}
            className="px-8 py-3.5 bg-transparent hover:bg-slate-800 border border-slate-800 rounded-full text-slate-300 hover:text-slate-100 font-medium text-[15px] transition-colors focus:outline-none focus:ring-2 focus:ring-slate-700"
          >
            Skip to Dashboard
          </button>
        </div>

        {/* Minimal Footer specs */}
        <div className="mt-24 flex gap-6 text-[11px] font-mono text-slate-500 uppercase tracking-widest">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400/50"></span>
            Vision Core
          </div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/50"></span>
            Neural Net
          </div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { LandingView });
