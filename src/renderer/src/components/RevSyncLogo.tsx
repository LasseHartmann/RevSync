import React from 'react';

export const RevSyncLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-asphalt-800 border border-asphalt-700 shadow-cockpit">
        <svg viewBox="0 0 36 36" className="h-6 w-6">
          <path
            d="M7 25 A12 12 0 1 1 29 25"
            fill="none"
            stroke="#242E42"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M7 25 A12 12 0 0 1 25.5 10"
            fill="none"
            stroke="#FF3B30"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <line
            x1="18"
            y1="21"
            x2="25.5"
            y2="13"
            stroke="#F8FAFC"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="18" cy="21" r="2.5" fill="#FF3B30" />
          <circle cx="28" cy="27" r="3" fill="#1DB954" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-[15px] font-bold tracking-[0.09em] text-slate-100">
            REV<span className="text-ember-500">SYNC</span>
          </span>
          <span className="text-[9px] font-semibold tracking-[0.2em] text-slate-500 uppercase mt-0.5">
            Telemetry Audio
          </span>
        </div>
      )}
    </div>
  );
};
