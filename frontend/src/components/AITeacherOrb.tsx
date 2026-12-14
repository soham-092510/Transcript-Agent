import React from 'react';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

interface AITeacherOrbProps {
  state: OrbState;
  size?: number;
}

/**
 * Pure CSS/SVG GPU-accelerated animated AI Companion Orb.
 * Reflects real backend / microphone / TTS states without external assets or paid APIs.
 */
export const AITeacherOrb: React.FC<AITeacherOrbProps> = ({ state, size = 92 }) => {
  const glowColor =
    state === 'listening'
      ? 'rgba(56, 189, 248, 0.55)'
      : state === 'thinking'
      ? 'rgba(168, 85, 247, 0.6)'
      : state === 'speaking'
      ? 'rgba(20, 184, 166, 0.6)'
      : state === 'error'
      ? 'rgba(244, 63, 94, 0.55)'
      : 'rgba(56, 189, 248, 0.35)';

  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{ width: size, height: size }}
      aria-label={`AI Teacher status: ${state}`}
    >
      {/* Outer Orbital Energy Halo */}
      <div
        className={`absolute inset-0 rounded-full transition-all duration-300 ${
          state === 'listening'
            ? 'animate-ping bg-cyan-400/20'
            : state === 'speaking'
            ? 'll-orb-speak-ring bg-teal-400/20'
            : state === 'thinking'
            ? 'll-orb-spin-ring'
            : 'll-orb-breathe bg-sky-500/10'
        }`}
        style={{
          boxShadow: `0 0 28px ${glowColor}`,
          border: state === 'thinking' ? '2px dashed rgba(168,85,247,0.75)' : '1px solid rgba(56,189,248,0.28)',
        }}
      />

      {/* Secondary Tilted Neural Ring */}
      <svg
        viewBox="0 0 100 100"
        className={`absolute inset-0 w-full h-full pointer-events-none ${
          state === 'thinking' ? 'll-orb-spin-slow' : 'll-orb-float'
        }`}
      >
        <defs>
          <linearGradient id="orbRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#A855F7" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        <ellipse
          cx="50"
          cy="50"
          rx="44"
          ry="18"
          fill="none"
          stroke="url(#orbRingGrad)"
          strokeWidth="1.4"
          transform="rotate(-22 50 50)"
          opacity={state === 'idle' ? 0.55 : 0.9}
        />
        <ellipse
          cx="50"
          cy="50"
          rx="42"
          ry="16"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="1"
          transform="rotate(24 50 50)"
          opacity={state === 'listening' || state === 'speaking' ? 0.85 : 0.35}
        />
      </svg>

      {/* Core Luminous Sphere & Expressive Visor */}
      <div
        className="relative z-10 rounded-full flex items-center justify-center ll-orb-float"
        style={{
          width: size * 0.64,
          height: size * 0.64,
          background:
            'radial-gradient(circle at 32% 28%, #67E8F9 0%, #3B82F6 38%, #6D28D9 78%, #1E1B4B 100%)',
          boxShadow: `inset 0 2px 8px rgba(255,255,255,0.45), 0 0 22px ${glowColor}`,
        }}
      >
        {/* Inner Dark Glass Visor */}
        <div className="w-[74%] h-[44%] rounded-full bg-slate-950/90 border border-cyan-300/35 flex items-center justify-center gap-2 shadow-inner">
          {state === 'thinking' ? (
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-violet-300 animate-bounce" style={{ animationDelay: '120ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-teal-300 animate-bounce" style={{ animationDelay: '240ms' }} />
            </div>
          ) : state === 'error' ? (
            <span className="text-[11px] font-bold text-rose-400">!</span>
          ) : (
            <>
              {/* Friendly glowing eyes matching Command Center Orb */}
              <span
                className={`block w-2.5 h-2.5 rounded-full border-t-2 border-cyan-300 transition-transform ${
                  state === 'speaking' ? 'scale-y-110' : 'scale-y-90'
                }`}
                style={{ boxShadow: '0 -2px 6px rgba(103,232,249,0.75)' }}
              />
              <span
                className={`block w-2.5 h-2.5 rounded-full border-t-2 border-cyan-300 transition-transform ${
                  state === 'speaking' ? 'scale-y-110' : 'scale-y-90'
                }`}
                style={{ boxShadow: '0 -2px 6px rgba(103,232,249,0.75)' }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
