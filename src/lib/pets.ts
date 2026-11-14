// Client-safe (no server imports), so the game can use it too.

import type { PetSpecies } from "./types";

/** Real-world coat colours. `base`/`accent`/`belly` drive sprite recolouring. */
export const PET_COATS: Record<PetSpecies, { key: string; label: string; base: string; accent: string; belly: string }[]> = {
  cat: [
    { key: "orange_tabby", label: "Orange tabby", base: "#e8893a", accent: "#b85a1c", belly: "#f8e0c0" },
    { key: "black", label: "Black", base: "#2a2630", accent: "#141218", belly: "#3a3640" },
    { key: "white", label: "White", base: "#f4f0e8", accent: "#d8d0c4", belly: "#ffffff" },
    { key: "grey", label: "Grey", base: "#8a8a94", accent: "#5e5e68", belly: "#c8c8d0" },
    { key: "tuxedo", label: "Tuxedo", base: "#2a2630", accent: "#141218", belly: "#f4f0e8" },
    { key: "calico", label: "Calico", base: "#f4f0e8", accent: "#e8893a", belly: "#2a2630" },
    { key: "cream", label: "Cream", base: "#f0d8a8", accent: "#d8b880", belly: "#fbf0d8" },
  ],
  dog: [
    { key: "golden", label: "Golden", base: "#e0a848", accent: "#b87c28", belly: "#f4d898" },
    { key: "black", label: "Black", base: "#2a2630", accent: "#141218", belly: "#3a3640" },
    { key: "chocolate", label: "Chocolate", base: "#6a4028", accent: "#4a2a18", belly: "#8a5838" },
    { key: "white", label: "White", base: "#f4f0e8", accent: "#d8d0c4", belly: "#ffffff" },
    { key: "brown_white", label: "Brown & white", base: "#a8683a", accent: "#7a4a24", belly: "#f4f0e8" },
    { key: "black_tan", label: "Black & tan", base: "#2a2630", accent: "#c07838", belly: "#c07838" },
    { key: "grey", label: "Grey", base: "#8a8a94", accent: "#5e5e68", belly: "#c8c8d0" },
  ],
};
