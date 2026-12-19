import React, { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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

const POPOVER_MARGIN = 12;
const POPOVER_GAP = 8;

const GardenAmbianceControlImpl: React.FC<GardenAmbianceControlProps> = ({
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
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({
    top: 64,
    left: POPOVER_MARGIN,
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const activeTheme = GARDEN_THEMES[theme] ?? GARDEN_THEMES.sakura;
  const activeSpecies = GARDEN_SPECIES[species] ?? GARDEN_SPECIES.sakura;

  const updatePopoverPosition = useCallback(() => {
    const anchor = containerRef.current ?? triggerRef.current;
    const dialog = dialogRef.current;
    if (!anchor) return;

    const ar = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popW = dialog ? dialog.offsetWidth : Math.min(214, vw - POPOVER_MARGIN * 2);
    const popH = dialog ? dialog.offsetHeight : 220;

    // Prefer right-aligning flush with the 3-button control group, then clamp strictly inside viewport margins
    let left = ar.right - popW;
    if (left < POPOVER_MARGIN) left = ar.left;
    left = Math.max(POPOVER_MARGIN, Math.min(vw - popW - POPOVER_MARGIN, left));

    // Prefer opening below; flip above if there isn't enough room below
    let top = ar.bottom + POPOVER_GAP;
    if (top + popH > vh - POPOVER_MARGIN && ar.top - POPOVER_GAP - popH >= POPOVER_MARGIN) {
      top = ar.top - POPOVER_GAP - popH;
    } else if (top + popH > vh - POPOVER_MARGIN) {
      top = Math.max(POPOVER_MARGIN, vh - popH - POPOVER_MARGIN);
    }

    setPopoverPos((prev) =>
      prev.top === Math.round(top) && prev.left === Math.round(left)
        ? prev
        : { top: Math.round(top), left: Math.round(left) }
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePopoverPosition();
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        !containerRef.current?.contains(target) &&
        !dialogRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onViewportChange = () => updatePopoverPosition();

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange);
    };
  }, [open, updatePopoverPosition]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1.5 shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Garden ambiance: ${activeTheme.name}, ${activeSpecies.name}`}
        className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/90 border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
      >
        <span
          className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
          style={{ backgroundColor: activeTheme.dot }}
          aria-hidden="true"
        />
        <span className="hidden min-[400px]:inline">{activeTheme.short}</span>
      </button>

      <button
        type="button"
        onClick={onWindGust}
        title="Send a gentle wind gust"
        aria-label="Send a gentle wind gust"
        className="min-h-[36px] min-w-[36px] rounded-lg bg-white/90 border border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center justify-center cursor-pointer touch-manipulation"
      >
        <Wind className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleSound}
        aria-pressed={soundEnabled}
        title={soundEnabled ? 'Mute background music' : 'Play calm background music'}
        aria-label={soundEnabled ? 'Mute background music' : 'Play calm background music'}
        className={`min-h-[36px] min-w-[36px] rounded-lg border inline-flex items-center justify-center cursor-pointer touch-manipulation ${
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
          ref={dialogRef}
          role="dialog"
          aria-label="Garden ambiance settings"
          style={{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px` }}
          className="fixed z-50 w-[228px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl bg-[#FAF9F6]/97 backdrop-blur-sm border border-[#E6E2DA] shadow-lg p-2.5 space-y-2.5"
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5E5952] mb-1.5 px-0.5 leading-none">
              Ambiance
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {GARDEN_THEME_ORDER.map((id, idx) => {
                const t = GARDEN_THEMES[id];
                const active = id === theme;
                const isLastOdd =
                  idx === GARDEN_THEME_ORDER.length - 1 && GARDEN_THEME_ORDER.length % 2 === 1;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectTheme(id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] leading-none text-left inline-flex items-center gap-1.5 cursor-pointer border whitespace-nowrap touch-manipulation ${
                      isLastOdd ? 'col-span-2' : ''
                    } ${
                      active
                        ? 'bg-[#23211E] text-white border-[#23211E] font-medium'
                        : 'bg-white/90 text-[#23211E] border-[#E6E2DA] hover:bg-[#F3F1EC]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: t.dot }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{t.short}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-[#E6E2DA]">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5E5952] mb-1.5 px-0.5 leading-none">
              Tree
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {GARDEN_SPECIES_ORDER.map((id) => {
                const s = GARDEN_SPECIES[id];
                const active = id === species;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectSpecies(id)}
                    className={`min-h-[34px] px-1.5 py-1 rounded-lg text-[11px] leading-none font-medium cursor-pointer border whitespace-nowrap touch-manipulation ${
                      active
                        ? 'bg-[#254D34] text-white border-[#254D34]'
                        : 'bg-white/90 text-[#23211E] border-[#E6E2DA] hover:bg-[#F3F1EC]'
                    }`}
                  >
                    {s.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-[#E6E2DA]">
            <button
              type="button"
              onClick={onPlantNewSeed}
              className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#E6E2DA] text-[11px] leading-none font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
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

export const GardenAmbianceControl = memo(GardenAmbianceControlImpl);
