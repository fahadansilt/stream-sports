import { useCallback, useEffect, useState } from 'react';

const FAVORITES_KEY = 'pitchcast_favorites_v1';
const CUSTOM_M3U_KEY = 'pitchcast_custom_m3u_v1';
const THEME_KEY = 'pitchcast_theme_v1';

export type ThemeMode = 'dark' | 'light';

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, toggleTheme };
}

export function useFavorites() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favoriteIds));
    } catch {
      // ignore quota errors
    }
  }, [favoriteIds]);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const isFavorite = useCallback(
    (id: string) => favoriteIds.includes(id),
    [favoriteIds]
  );

  return { favoriteIds, toggleFavorite, isFavorite };
}

export function useCustomM3uStorage() {
  const [customSourceUrl, setCustomSourceUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(CUSTOM_M3U_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const saveCustomSourceUrl = useCallback((url: string) => {
    const trimmed = url.trim();
    setCustomSourceUrl(trimmed);
    try {
      if (trimmed) {
        localStorage.setItem(CUSTOM_M3U_KEY, trimmed);
      } else {
        localStorage.removeItem(CUSTOM_M3U_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  return { customSourceUrl, saveCustomSourceUrl };
}
