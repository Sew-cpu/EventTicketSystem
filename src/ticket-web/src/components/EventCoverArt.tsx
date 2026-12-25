import React, { useState } from 'react';
import { Flame, Music2, Cpu, Trophy, Ban, Clock, MapPin, Palette } from 'lucide-react';

interface EventCoverArtProps {
  title: string;
  venue?: string;
  city?: string;
  imageUrl?: string;
  accentTheme: string;
  category: string;
  remainingTickets: number;
  isPastEvent?: boolean;
  aspectClass?: string;
}

export const EventCoverArt: React.FC<EventCoverArtProps> = ({
  title,
  venue,
  city,
  imageUrl,
  accentTheme,
  category,
  remainingTickets,
  isPastEvent = false,
  aspectClass = 'aspect-[16/9]',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isSoldOut = remainingTickets <= 0;
  const isAlmostSoldOut = !isPastEvent && remainingTickets > 0 && remainingTickets <= 5;

  const fallbackTheme = (() => {
    switch (accentTheme) {
      case 'amber-acoustic':
        return {
          gradient: 'from-amber-700 via-orange-600 to-rose-800',
          icon: <Music2 className="w-8 h-8 text-amber-100" />,
        };
      case 'indigo-tech':
        return {
          gradient: 'from-indigo-800 via-blue-700 to-cyan-700',
          icon:
            category === 'Nghệ thuật & Triển lãm' ? (
              <Palette className="w-8 h-8 text-cyan-100" />
            ) : (
              <Cpu className="w-8 h-8 text-cyan-100" />
            ),
        };
      case 'rose-stadium':
        return {
          gradient: 'from-fuchsia-800 via-rose-700 to-orange-600',
          icon: <Music2 className="w-8 h-8 text-rose-100" />,
        };
      default:
        return {
          gradient: 'from-emerald-800 via-teal-700 to-cyan-800',
          icon: <Trophy className="w-8 h-8 text-emerald-100" />,
        };
    }
  })();

  const showRealImage = Boolean(imageUrl && imageUrl.trim().length > 0 && !imgFailed);

  return (
    <div
      className={`relative w-full ${aspectClass} overflow-hidden bg-gradient-to-br ${fallbackTheme.gradient} select-none`}
    >
      {showRealImage ? (
        <img
          src={imageUrl}
          alt={`Ảnh bìa sự kiện ${title}${venue ? ` tại ${venue}` : ''}`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center opacity-30">
          <div className="w-24 h-24 rounded-3xl bg-white/15 flex items-center justify-center border border-white/25">
            {fallbackTheme.icon}
          </div>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/20 to-slate-950/30" />

      <div className="relative z-10 h-full p-4 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-900/65 text-white backdrop-blur-md border border-white/20">
              {category}
            </span>
            {city && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white/20 text-white backdrop-blur-md border border-white/20">
                <MapPin className="w-3 h-3" />
                {city}
              </span>
            )}
          </div>

          {isPastEvent ? (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-slate-800/95 text-slate-200 shadow-sm whitespace-nowrap">
              <Clock className="w-3.5 h-3.5" />
              Đã diễn ra
            </span>
          ) : isSoldOut ? (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-slate-900/95 text-white shadow-sm whitespace-nowrap">
              <Ban className="w-3.5 h-3.5 text-rose-400" />
              Hết vé
            </span>
          ) : isAlmostSoldOut ? (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-300 text-amber-950 shadow-sm whitespace-nowrap">
              <Flame className="w-3.5 h-3.5 text-rose-600 fill-rose-600" />
              Sắp hết vé
            </span>
          ) : null}
        </div>

        <div className="flex items-end justify-end">
          <span className="text-[11px] font-medium tracking-wide text-white/95 bg-slate-950/55 px-2.5 py-1 rounded-lg backdrop-blur-sm border border-white/10">
            Vé điện tử QR chính thức
          </span>
        </div>
      </div>
    </div>
  );
};
