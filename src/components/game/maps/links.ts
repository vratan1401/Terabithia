// Door coordinates shared by both sides of every warp, so they can't drift apart.

/** Town door tiles (on the building's bottom wall row). Stand one tile below to enter. */
export const TOWN_DOOR = {
  house: { x: 8, y: 11 },
  lab: { x: 34, y: 11 },
  archive: { x: 8, y: 26 },
} as const;

/** Every interior is a 12x9 room whose front door sits in the bottom wall here. */
export const ROOM_W = 12;
export const ROOM_H = 9;
export const FRONT_DOOR = { x: 6, y: 8 } as const;

/** The house's back door (in the top wall face) and the backyard's door into the house. */
export const HOUSE_BACK_DOOR = { x: 10, y: 2 } as const;
export const BACKYARD_DOOR = { x: 6, y: 8 } as const;
