import { createContext, useContext, useEffect, useState } from "react";

import { runEnboxPromise, runEnboxSync } from "@/enbox/effect/runtime";
import { localStorageGetEffect, localStorageSetEffect } from "@/lib/browser-effects";

type Theme = "dark" | "light" | "system";

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const initialState: ThemeProviderState = {
  theme: "system",
  setTheme: () => null,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "vite-ui-theme",
  ...props
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(
    () => (runEnboxSync(localStorageGetEffect(storageKey)) as Theme | null) || defaultTheme
  );

  useEffect(() => {
    const root = window.document.documentElement;

    root.classList.remove("light", "dark");
    root.dataset.product = "notesd";

    if (theme === "system") {
      const systemTheme = window.matchMedia("(prefers-color-scheme: dark)")
        .matches
        ? "dark"
        : "light";

      root.classList.add(systemTheme);
      root.dataset.theme = systemTheme;
      root.style.setProperty("color-scheme", systemTheme);
      return;
    }

    root.classList.add(theme);
    root.dataset.theme = theme;
    root.style.setProperty("color-scheme", theme);
  }, [theme]);

  const value = {
    theme,
    setTheme: (theme: Theme) => {
      void runEnboxPromise(localStorageSetEffect(storageKey, theme));
      setTheme(theme);
    },
  };

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined)
    throw new Error("useTheme must be used within a ThemeProvider");

  return context;
};
