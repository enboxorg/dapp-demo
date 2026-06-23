import { BrowserRouter as Router, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { LifeBuoyIcon, ListChecksIcon, SettingsIcon } from "lucide-react";

import PWABadge from "@/PWABadge.tsx";
import { SettingsPage } from "@/pages/settings-page";
import { HomePage } from "@/pages/home-page";
import { AboutPage } from "@/pages/about-page";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { EnboxProvider } from "@/enbox/EnboxProvider";
import { EnboxConnection } from "@/enbox/EnboxConnection";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/mode-toggle";
import { useEnbox } from "@/enbox";

export const App = () => {
  return (
    <Router>
      <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
        <EnboxProvider>
          <div className="min-h-screen bg-background text-foreground">
            <AppHeader />
            <div className="mx-auto w-full max-w-7xl px-4 py-5 md:px-6">
              <Routes>
                <Route path="/about" element={<AboutPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/" element={<HomePage />} />
              </Routes>
            </div>
            <PWABadge />
            <Toaster />
          </div>
        </EnboxProvider>
      </ThemeProvider>
    </Router>
  );
};

function AppHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isConnected } = useEnbox();

  const navItems = [
    { label: "Boards", path: "/", icon: ListChecksIcon, visible: true },
    { label: "Settings", path: "/settings", icon: SettingsIcon, visible: isConnected },
    { label: "About", path: "/about", icon: LifeBuoyIcon, visible: true },
  ];

  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 md:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <button
            type="button"
            className="flex min-w-0 items-center gap-3 text-left"
            onClick={() => navigate("/")}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <ListChecksIcon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold tracking-normal">Focus Boards</span>
              <span className="block truncate text-xs text-muted-foreground">Enbox DApp</span>
            </span>
          </button>
          <div className="lg:hidden">
            <ModeToggle />
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <nav className="flex flex-wrap gap-1">
            {navItems.filter((item) => item.visible).map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Button
                  key={item.path}
                  variant={isActive ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => navigate(item.path)}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  {item.label}
                </Button>
              );
            })}
          </nav>
          <div className="hidden lg:block">
            <ModeToggle />
          </div>
          <div className="w-full lg:w-auto">
            <EnboxConnection compact connectButtonClassName="w-full justify-between" />
          </div>
        </div>
      </div>
    </header>
  );
}
