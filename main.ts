// Lantern Vale entry program (Node 22, standard library only).
// Hands in game/ + screenshots/ and writes dossier.json with the vendored
// make.fun library, exactly the contract the gate re-runs byte for byte.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}
// Self-check before hand-in: the judged artifact needs its four screenshots.
const shots = readdirSync(join(out, "screenshots")).filter((f) => f.endsWith(".jpg"));
if (shots.length !== 4) throw new Error(`expected 4 screenshots, found ${shots.length}`);
writeFileSync(
  join(out, "dossier.json"),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
console.log("Lantern Vale handed in: game/, screenshots/, dossier.json");
