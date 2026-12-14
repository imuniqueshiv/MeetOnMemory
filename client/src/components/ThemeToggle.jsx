import React from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import useTheme from "../context/useTheme.jsx";

const THEME_OPTIONS = [
  {
    mode: "light",
    label: "Light",
    ariaLabel: "Switch to light theme",
    title: "Light theme",
    Icon: Sun,
    activeClassName: "text-amber-600 dark:text-amber-400",
  },
  {
    mode: "dark",
    label: "Dark",
    ariaLabel: "Switch to dark theme",
    title: "Dark theme",
    Icon: Moon,
    activeClassName: "text-blue-600 dark:text-blue-400",
  },
  {
    mode: "system",
    label: "System",
    ariaLabel: "Switch to system color scheme",
    title: "System preference",
    Icon: Monitor,
    activeClassName: "text-purple-600 dark:text-purple-400",
  },
];

/**
 * Reusable ThemeToggle component supporting Light, Dark, and System color scheme selection.
 * Persists selection in localStorage and updates root document dark class.
 */
const ThemeToggle = ({ showLabel = true, className = "" }) => {
  const { theme, setThemeMode, toggleTheme } = useTheme();

  const selectTheme = (mode) => {
    if (setThemeMode) {
      setThemeMode(mode);
    } else if (theme !== mode) {
      // Keeps the control usable if a lightweight test/provider omits setThemeMode.
      toggleTheme();
    }
  };

  return (
    <div
      role="group"
      aria-label="Theme selection"
      className={`inline-flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-700 ${className}`}
    >
      {THEME_OPTIONS.map(
        ({ mode, label, ariaLabel, title, Icon, activeClassName }) => {
          const isActive = theme === mode;

          return (
            <button
              key={mode}
              type="button"
              onClick={() => selectTheme(mode)}
              aria-label={ariaLabel}
              aria-pressed={isActive}
              title={title}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-gray-900 ${
                isActive
                  ? `bg-white dark:bg-gray-700 shadow-xs ${activeClassName}`
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
              }`}
            >
              <Icon size={15} aria-hidden="true" />
              {showLabel && <span>{label}</span>}
            </button>
          );
        },
      )}
    </div>
  );
};

export default ThemeToggle;
