// The world at `/`: full screen, no TopBar. Navigation lives in the in-game Start menu
// (or the plain-mode menu), plus a visually hidden list of links for screen readers.

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
