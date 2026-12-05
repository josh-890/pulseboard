// Copies the MediaPipe vision wasm from node_modules into public/mediapipe/wasm (gitignored),
// so the pose tracer loads it from the app itself — nothing is fetched from a CDN (2026-12-05).
// Runs before `next dev` and `next build` (predev / prebuild). The pose model
// (public/mediapipe/pose_landmarker_full.task) is checked in.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const from = join("node_modules", "@mediapipe", "tasks-vision", "wasm");
const to = join("public", "mediapipe", "wasm");
mkdirSync(to, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) copyFileSync(join(from, f), join(to, f));
