import React from 'react';
import { Flame, Music2, Cpu, Trophy, Ban } from 'lucide-react';

interface EventCoverArtProps {
  accentTheme: string;
  category: string;
  remainingTickets: number;
  compact?: boolean;
}

export const EventCoverArt: React.FC<EventCoverArtProps> = ({
  accentTheme,
  category,
  remainingTickets,
  compact = false,
}) => {
  const isSoldOut = remainingTickets <= 0;
  const isAlmostSoldOut = remainingTickets > 0 && remainingTickets <= 5;

  const themeConfig = (() => {
    switch (accentTheme) {
      case 'amber-acoustic':
        return {
          gradient: 'from-amber-600 via-orange-600 to-rose-700',
          icon: <Music2 className="w-7 h-7 text-amber-100" />,
          pattern: (
            <svg
              className="absolute inset-0 w-full h-full opacity-25"
              viewBox="0 0 400 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="340" cy="40" r="95" stroke="white" strokeWidth="1.5" strokeDasharray="6 6" />
              <circle cx="340" cy="40" r="65" stroke="white" strokeWidth="1.5" />
              <circle cx="340" cy="40" r="35" stroke="white" strokeWidth="1.5" />
              <path
                d="M0 150 Q 90 95, 180 145 T 360 130 T 450 160"
                stroke="white"
                strokeWidth="2"
                fill="none"
              />
              <path
                d="M0 172 Q 100 120, 200 165 T 400 148"
                stroke="white"
                strokeWidth="1.25"
                fill="none"
              />
            </svg>
          ),
        };
      case 'indigo-tech':
        return {
          gradient: 'from-indigo-700 via-blue-700 to-cyan-600',
          icon: <Cpu className="w-7 h-7 text-cyan-100" />,
          pattern: (
            <svg
              className="absolute inset-0 w-full h-full opacity-25"
              viewBox="0 0 400 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M30 20 H120 L150 55 H260 L295 25 H380"
                stroke="white"
                strokeWidth="1.5"
              />
              <path
                d="M15 155 H95 L130 120 H235 L270 160 H390"
                stroke="white"
                strokeWidth="1.5"
              />
              <circle cx="150" cy="55" r="5" fill="white" />
              <circle cx="260" cy="55" r="5" fill="white" />
              <circle cx="130" cy="120" r="5" fill="white" />
              <circle cx="235" cy="120" r="5" fill="white" />
              <rect x="300" y="65" width="65" height="65" rx="12" stroke="white" strokeWidth="1.5" />
            </svg>
          ),
        };
      case 'rose-stadium':
        return {
          gradient: 'from-fuchsia-700 via-rose-600 to-orange-500',
          icon: <Music2 className="w-7 h-7 text-rose-100" />,
          pattern: (
            <svg
              className="absolute inset-0 w-full h-full opacity-25"
              viewBox="0 0 400 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <line x1="60" y1="0" x2="155" y2="200" stroke="white" strokeWidth="2" />
              <line x1="340" y1="0" x2="245" y2="200" stroke="white" strokeWidth="2" />
              <line x1="200" y1="0" x2="200" y2="200" stroke="white" strokeWidth="1.2" strokeDasharray="5 5" />
              <circle cx="200" cy="110" r="72" stroke="white" strokeWidth="1.5" />
              <circle cx="200" cy="110" r="42" stroke="white" strokeWidth="1.2" />
            </svg>
          ),
        };
      default:
        return {
          gradient: 'from-emerald-700 via-teal-600 to-cyan-700',
          icon: <Trophy className="w-7 h-7 text-emerald-100" />,
          pattern: (
            <svg
              className="absolute inset-0 w-full h-full opacity-25"
              viewBox="0 0 400 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <polygon points="310,20 375,58 375,132 310,170 245,132 245,58" stroke="white" strokeWidth="1.8" />
              <polygon points="310,45 352,70 352,120 310,145 268,120 268,70" stroke="white" strokeWidth="1.2" />
              <path d="M10 170 L110 90 L165 130 L245 58" stroke="white" strokeWidth="2" />
            </svg>
          ),
        };
    }
  })();

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${themeConfig.gradient} ${
        compact ? 'h-36 rounded-xl' : 'h-48'
      } select-none`}
    >
      {themeConfig.pattern}
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10" />

      <div className="relative z-10 h-full p-4 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-white/20 text-white backdrop-blur-md border border-white/25">
            {category}
          </span>

          {isSoldOut ? (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-slate-900/90 text-white shadow-sm">
              <Ban className="w-3.5 h-3.5 text-rose-400" />
              Hết vé
            </span>
          ) : isAlmostSoldOut ? (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-300 text-amber-950 shadow-sm animate-pulse">
              <Flame className="w-3.5 h-3.5 text-rose-600 fill-rose-600" />
              Sắp hết vé
            </span>
          ) : null}
        </div>

        <div className="flex items-end justify-between">
          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-inner">
            {themeConfig.icon}
          </div>
          <span className="text-[11px] font-medium tracking-wide text-white/85 bg-black/25 px-2.5 py-1 rounded-lg backdrop-blur-sm">
            Vé điện tử xác nhận tức thì
          </span>
        </div>
      </div>
    </div>
  );
};
