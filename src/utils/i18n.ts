import { useCallback, useEffect, useState } from 'react';

export type StudioLocale = 'it' | 'en';

const LOCALE_STORAGE_KEY = 'c64-studio-locale-v1';

const DICTIONARY = {
  it: {
    brand: 'C64 Game Engine Studio',
    navCreate: 'Crea',
    navRefine: 'Rifinisci',
    navPlay: 'Gioca / Esporta',
    navWizard: 'Nuovo Gioco',
    navMore: 'Altro',
    navRoadmap: 'Roadmap',
    navHelp: 'Guida & Tutorial',
    subSprites: 'Sprite (24×21)',
    subCharset: 'Caratteri (8×8)',
    subScreen: 'Schermi (40×25)',
    subLevels: 'Mappe Livelli',
    subSid: 'Audio SID',
    activeProject: 'Progetto attivo',
    footerTag: 'C64 Game Engine Studio · Motore Assembly 6502 modulare per Commodore 64',
    footerOrigin: 'Origine refactoring: alby69/c64-space-invaders',
    consoleTitle: 'Console Errori ACME & Manifest',
    noErrors: 'Compilazione pulita e vincoli C64 soddisfatti.',
    playHeader: 'Stazione Arcade, Galleria & Export Finale',
    playSub: 'Gioca a schermo intero, esporta .PRG / .D64 / .CRT per VICE o SD2IEC e condividi progetti con licenze tracciate.',
    exportPrg: 'Scarica .PRG',
    exportD64: 'Disco .D64',
    exportCrt: 'Cartuccia .CRT',
    exportBundle: 'Bundle Nostr/IPFS',
    exportCredits: 'CREDITS.txt',
    tutorialBadge: 'Tutorial 10 min',
  },
  en: {
    brand: 'C64 Game Engine Studio',
    navCreate: 'Create',
    navRefine: 'Refine',
    navPlay: 'Play / Export',
    navWizard: 'New Game',
    navMore: 'More',
    navRoadmap: 'Roadmap',
    navHelp: 'Guide & Tutorial',
    subSprites: 'Sprites (24×21)',
    subCharset: 'Charset (8×8)',
    subScreen: 'Screens (40×25)',
    subLevels: 'Level Maps',
    subSid: 'SID Audio',
    activeProject: 'Active project',
    footerTag: 'C64 Game Engine Studio · Modular 6502 Assembly Engine for Commodore 64',
    footerOrigin: 'Refactoring origin: alby69/c64-space-invaders',
    consoleTitle: 'ACME & Manifest Error Console',
    noErrors: 'Clean build and all C64 hardware constraints satisfied.',
    playHeader: 'Arcade Station, Gallery & Final Export',
    playSub: 'Play fullscreen, export .PRG / .D64 / .CRT for VICE or SD2IEC, and share licensed projects.',
    exportPrg: 'Download .PRG',
    exportD64: '.D64 Disk',
    exportCrt: '.CRT Cartridge',
    exportBundle: 'Nostr/IPFS Bundle',
    exportCredits: 'CREDITS.txt',
    tutorialBadge: '10-Min Tutorial',
  },
} as const;

export type StudioStrings = (typeof DICTIONARY)['it'];

export function getStudioStrings(locale: StudioLocale): StudioStrings {
  return (DICTIONARY[locale] ?? DICTIONARY.it) as StudioStrings;
}

export function getInitialStudioLocale(): StudioLocale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'it') return saved;
  } catch {
    // ignore in Node/SSR
  }
  return 'it';
}

export function useStudioLocale(): [StudioLocale, (next: StudioLocale) => void] {
  const [locale, setLocaleState] = useState<StudioLocale>(getInitialStudioLocale);

  useEffect(() => {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore
    }
  }, [locale]);

  const setLocale = useCallback((next: StudioLocale) => {
    setLocaleState(next);
  }, []);

  return [locale, setLocale];
}
