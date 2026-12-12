import React, {
  createContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";

const ThemeContext = createContext(undefined);

const THEME_MODES = ["light", "dark", "system"];

const normalizeThemeMode = (mode) =>
  THEME_MODES.includes(mode) ? mode : "system";

const getStoredThemeMode = () => {
  if (typeof window === "undefined") return "system";
  try {
    return normalizeThemeMode(localStorage.getItem("theme"));
  } catch {
    return "system";
  }
};

const getSystemPreference = () => {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
};

const applyThemeToDocument = (actualTheme) => {
  if (typeof document === "undefined") return;
  const isDark = actualTheme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
};

export const ThemeProvider = ({ children }) => {
  const [themeMode, setThemeModeState] = useState(() => getStoredThemeMode());
  const [resolvedTheme, setResolvedTheme] = useState(() => {
    const mode = getStoredThemeMode();
    return mode === "system" ? getSystemPreference() : mode;
  });
  const [mounted, setMounted] = useState(false);

  // Synchronize document dark class and system listener
  useEffect(() => {
    setMounted(true);
    const mode = normalizeThemeMode(themeMode);
    const actualTheme = mode === "system" ? getSystemPreference() : mode;

    setResolvedTheme(actualTheme);
    applyThemeToDocument(actualTheme);

    if (
      mode === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia
    ) {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const handleChange = (e) => {
        const newSystemTheme = e.matches ? "dark" : "light";
        setResolvedTheme(newSystemTheme);
        applyThemeToDocument(newSystemTheme);
      };

      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener("change", handleChange);
        return () => mediaQuery.removeEventListener("change", handleChange);
      }
    }
  }, [themeMode]);

  const setThemeMode = useCallback((mode) => {
    const nextMode = normalizeThemeMode(mode);
    setThemeModeState(nextMode);
    try {
      if (nextMode === "system") {
        localStorage.removeItem("theme");
      } else {
        localStorage.setItem("theme", nextMode);
      }
    } catch {
      // Ignore storage failures (private mode / disabled storage).
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const nextMode = resolvedTheme === "light" ? "dark" : "light";
    setThemeMode(nextMode);
  }, [resolvedTheme, setThemeMode]);

  const value = useMemo(
    () => ({
      theme: themeMode,
      resolvedTheme,
      setThemeMode,
      toggleTheme,
      mounted,
    }),
    [themeMode, resolvedTheme, setThemeMode, toggleTheme, mounted],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

export { ThemeContext };
