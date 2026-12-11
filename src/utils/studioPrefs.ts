import { useEffect, useState } from 'react';

export type StudioExperienceMode = 'simple' | 'expert';

const UX_MODE_STORAGE_KEY = 'c64_studio_ux_mode';

export function getStoredStudioMode(): StudioExperienceMode {
  try {
    const val = localStorage.getItem(UX_MODE_STORAGE_KEY);
    return val === 'expert' ? 'expert' : 'simple';
  } catch {
    return 'simple';
  }
}

export function setStoredStudioMode(mode: StudioExperienceMode): void {
  try {
    localStorage.setItem(UX_MODE_STORAGE_KEY, mode);
    window.dispatchEvent(new CustomEvent('c64-ux-mode-change', { detail: mode }));
  } catch {
    // ignore storage quota / node env
  }
}

export function useStudioExperienceMode(): [StudioExperienceMode, (mode: StudioExperienceMode) => void] {
  const [mode, setModeState] = useState<StudioExperienceMode>(getStoredStudioMode);

  useEffect(() => {
    const onCustom = (e: Event) => {
      const next = (e as CustomEvent<StudioExperienceMode>).detail;
      if (next === 'simple' || next === 'expert') setModeState(next);
    };
    window.addEventListener('c64-ux-mode-change', onCustom);
    return () => window.removeEventListener('c64-ux-mode-change', onCustom);
  }, []);

  const update = (next: StudioExperienceMode) => {
    setModeState(next);
    setStoredStudioMode(next);
  };

  return [mode, update];
}
