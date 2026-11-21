import { writeFileSync } from "node:fs";
import { SCENES } from "@/components/game/maps";
writeFileSync(process.argv[2], JSON.stringify(SCENES));
