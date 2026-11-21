"use client";

// The full-screen world. A small hand-rolled tile engine:
// - tile-grid movement with smooth step interpolation (instant under reduced motion), last key wins
// - camera follows the player, clamped to the map; small maps are centred
// - GBA-style warps: walk into a door holding the direction; after ~300ms, fade → next scene
// - A (Enter/Space/Z) on objects/zones, typewriter dialog, Start menu (Esc/M)
// - optional pet that walks the player's exact path one tile behind and sits when idle
// - outdoor time-of-day tint (IST) with lamp glow
// - tap/click to move: shortest path to the tapped tile; doors are walked into, objects looked at
// - Pip's welcome walk for first visits: dialogs + camera glides to each place (see welcome.ts)
//
// This file is the screen; the engine is wired up in useGameEngine.ts. Pure rules (movement, routes,
// camera, interactions) live in their own modules with tests; see engine.test.ts.

import { FarmOverlay } from "@/components/SaveButton";
import { useNight } from "@/components/ThemeToggle";
import { BACKDROP } from "./constants";
import { GameDialog } from "./GameDialog";
import { A11yPlaces, ActionPrompt, ControlsHint, GAME_CSS, MapLabels, MenuButton, PetLabel, PlaceBanner } from "./hud";
import { menuEntries } from "./menu";
import { StartMenu } from "./StartMenu";
import { TouchPad } from "./TouchPad";
import { useGameEngine, type GameProps } from "./useGameEngine";

export type { GamePet, WelcomeMode } from "./state";

export function Game(props: GameProps) {
  const g = useGameEngine(props);
  const night = useNight();
  const entries = menuEntries(g.live.selfGuided, night);
  const { dialog, menuOpen } = g;

  return (
    <div
      ref={g.refs.root}
      className="fixed inset-0 overflow-hidden select-none"
      // No pinch-zoom, double-tap zoom or pull-to-refresh while playing.
      style={{ background: BACKDROP, touchAction: "none", overscrollBehavior: "none" }}
    >
      <style>{GAME_CSS}</style>
      {g.leaving && <FarmOverlay label="On the way…" />}

      <A11yPlaces entries={entries} />

      <canvas ref={g.refs.canvas} aria-hidden className="absolute inset-0 block" style={{ imageRendering: "pixelated" }} />

      <div ref={g.refs.world} aria-hidden className="pointer-events-none absolute top-0 left-0 will-change-transform">
        <MapLabels labels={g.scene?.labels} k={g.k} />
        {g.live.pet?.name && <PetLabel ref={g.refs.petLabel} name={g.live.pet.name} />}
        <ActionPrompt ref={g.refs.bubble} text={g.prompt} show={!!g.prompt && !dialog && !menuOpen} />
      </div>

      {g.banner && <PlaceBanner banner={g.banner} />}

      {g.hint && <ControlsHint touch={g.touch} />}

      <MenuButton hidden={menuOpen} onClick={g.menuButton} />

      {g.touch && <TouchPad hidden={!!dialog || menuOpen || g.leaving} onDir={g.padDir} onA={g.padA} />}

      {menuOpen && <StartMenu ref={g.refs.pad} entries={entries} onChoose={g.chooseMenu} onClose={() => g.toggleMenu(false)} />}

      {dialog && (
        <GameDialog
          key={dialog.key}
          ref={g.refs.pad}
          spec={dialog.spec}
          reduced={g.reduced}
          onClose={(choice) => g.closeDialog(choice, dialog.href, dialog.resolve)}
        />
      )}

      <form ref={g.refs.rest} action="/auth/signout" method="post" className="hidden" />

      <div ref={g.refs.fade} aria-hidden className="pointer-events-none absolute inset-0 z-30 bg-black opacity-100" />
    </div>
  );
}
