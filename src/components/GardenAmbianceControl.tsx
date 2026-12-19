import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, Volume2, VolumeX, Wind } from 'lucide-react';
import {
  GARDEN_SPECIES,
  GARDEN_SPECIES_ORDER,
  GARDEN_THEMES,
  GARDEN_THEME_ORDER,
  type GardenSpeciesId,
  type GardenThemeId,
} from '../lib/asciiGarden';

interface GardenAmbianceControlProps {
  theme: GardenThemeId;
  species: GardenSpeciesId;
  soundEnabled: boolean;
  onSelectTheme: (theme: GardenThemeId) => void;
  onSelectSpecies: (species: GardenSpeciesId) => void;
  onPlantNewSeed: () => void;
  onWindGust: () => void;
  onToggleSound: () => void;
}

export const GardenAmbianceControl: React.FC<GardenAmbianceControlProps> = ({
  theme,
  species,
  soundEnabled,
  onSelectTheme,
  onSelectSpecies,
  onPlantNewSeed,
  onWindGust,
  onToggleSound,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeTheme = GARDEN_THEMES[theme] ?? GARDEN_THEMES.sakura;
  const activeSpecies = GARDEN_SPECIES[species] ?? GARDEN_SPECIES.sakura;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Garden ambiance: ${activeTheme.name}, ${activeSpecies.name}`}
        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/90 border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
      >
        <span
          className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
          style={{ backgroundColor: activeTheme.dot }}
          aria-hidden="true"
        />
        <span>{activeTheme.short}</span>
      </button>

      <button
        type="button"
        onClick={onWindGust}
        title="Send a gentle wind gust"
        aria-label="Send a gentle wind gust"
        className="min-h-[34px] min-w-[34px] rounded-lg bg-white/90 border border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center justify-center cursor-pointer"
      >
        <Wind className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleSound}
        aria-pressed={soundEnabled}
        title={soundEnabled ? 'Mute garden soundscape' : 'Play soft garden soundscape'}
        aria-label={soundEnabled ? 'Mute garden soundscape' : 'Play soft garden soundscape'}
        className={`min-h-[34px] min-w-[34px] rounded-lg border inline-flex items-center justify-center cursor-pointer ${
          soundEnabled
            ? 'bg-[#254D34] border-[#254D34] text-white'
            : 'bg-white/90 border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E] hover:bg-[#F3F1EC]'
        }`}
      >
        {soundEnabled ? (
          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Garden ambiance settings"
          className="absolute left-0 sm:left-auto sm:right-0 top-[calc(100%+8px)] z-40 w-[264px] rounded-2xl bg-[#FAF9F6]/97 border border-[#E6E2DA] shadow-lg p-3.5 space-y-3.5"
        >
          <div>
            <p className="text-[11px] font-medium text-[#5E5952] mb-2">Ambiance</p>
            <div className="grid grid-cols-1 gap-1">
              {GARDEN_THEME_ORDER.map((id) => {
                const t = GARDEN_THEMES[id];
                const active = id === theme;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTheme(id)}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs text-left inline-flex items-center gap-2 cursor-pointer border ${
                      active
                        ? 'bg-[#23211E] text-white border-[#23211E] font-medium'
                        : 'bg-white/80 text-[#23211E] border-[#E6E2DA] hover:bg-[#F3F1EC]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: t.dot }}
                      aria-hidden="true"
                    />
                    <span>{t.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2.5 border-t border-[#E6E2DA]">
            <p className="text-[11px] font-medium text-[#5E5952] mb-2">Tree species</p>
            <div className="grid grid-cols-3 gap-1">
              {GARDEN_SPECIES_ORDER.map((id) => {
                const s = GARDEN_SPECIES[id];
                const active = id === species;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectSpecies(id)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer border ${
                      active
                        ? 'bg-[#254D34] text-white border-[#254D34]'
                        : 'bg-white/80 text-[#23211E] border-[#E6E2DA] hover:bg-[#F3F1EC]'
                    }`}
                  >
                    {s.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2.5 border-t border-[#E6E2DA] flex items-center gap-2">
            <button
              type="button"
              onClick={onPlantNewSeed}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New tree</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
