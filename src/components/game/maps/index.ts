// Every scene in the world, keyed by id. The engine reads maps only through here.

import type { SceneId, SceneMap } from "../types";
import { ARCHIVE } from "./archive";
import { BACKYARD } from "./backyard";
import { HOUSE } from "./house";
import { LAB } from "./lab";
import { TOWN } from "./town";

export const SCENES: Record<SceneId, SceneMap> = {
  town: TOWN,
  house: HOUSE,
  backyard: BACKYARD,
  lab: LAB,
  archive: ARCHIVE,
};
