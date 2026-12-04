import { Link } from "@tanstack/react-router";

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
      <defs>
        <linearGradient id="nr-g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <path
        d="M5 16 L13 8 L13 24 Z M13 8 L27 16 L13 24"
        fill="none"
        stroke="url(#nr-g)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="5" cy="16" r="2.6" fill="var(--primary)" />
      <circle cx="27" cy="16" r="2.6" fill="var(--accent)" />
    </svg>
  );
}

export function SiteHeader() {
  const link = "text-sm text-muted-foreground transition-colors hover:text-foreground";
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <Logo />
          NeuroRoute
        </Link>
        <nav className="flex items-center gap-5 sm:gap-7">
          <Link to="/" hash="architecture" className={`${link} hidden sm:inline`}>
            Architecture
          </Link>
          <Link to="/" hash="benchmark" className={`${link} hidden sm:inline`}>
            Benchmark
          </Link>
          <Link to="/real" className={`${link} hidden sm:inline`}>
            Real models
          </Link>
          <Link to="/impact" className={`${link} hidden sm:inline`}>
            Impact
          </Link>
          <Link to="/live" className={`${link} hidden sm:inline`}>
            Live APIs
          </Link>
          <Link to="/security" className={`${link} hidden md:inline`}>
            Security
          </Link>
          <Link
            to="/playground"
            className="rounded-full bg-gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-glow transition-transform hover:scale-105"
          >
            Open playground
          </Link>
        </nav>
      </div>
      <nav
        aria-label="Mobile navigation"
        className="flex gap-4 overflow-x-auto border-t border-border/40 px-5 py-2 font-mono text-xs sm:hidden"
      >
        <Link to="/" className={link}>
          Home
        </Link>
        <Link to="/real" className={link}>
          Real models
        </Link>
        <Link to="/impact" className={link}>
          Impact
        </Link>
        <Link to="/live" className={link}>
          Live APIs
        </Link>
        <Link to="/security" className={link}>
          Security
        </Link>
      </nav>
    </header>
  );
}
