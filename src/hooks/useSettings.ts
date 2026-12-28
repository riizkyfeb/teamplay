import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { db } from '../db/database';
import { DEFAULT_SETTINGS } from '../db/seedData';
import type { AppSettings } from '../types/models';
import { sound } from '../utils/sound';

export function useSettings(): AppSettings {
  const row = useLiveQuery(() => db.app_settings.get('app_settings'), []);

  let settings: AppSettings = DEFAULT_SETTINGS;
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value) as Partial<AppSettings>;
      settings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        timers: { ...DEFAULT_SETTINGS.timers, ...(parsed.timers ?? {}) },
        points: { ...DEFAULT_SETTINGS.points, ...(parsed.points ?? {}) },
      };
    } catch {
      settings = DEFAULT_SETTINGS;
    }
  }

  useEffect(() => {
    sound.configure(settings.soundEnabled, settings.soundVolume);
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.title = `${settings.appName} — Dashboard Permainan & Hiburan Tim`;
  }, [settings.soundEnabled, settings.soundVolume, settings.theme, settings.appName]);

  return settings;
}
