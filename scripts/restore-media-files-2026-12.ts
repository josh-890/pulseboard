/**
 * Restores the image files of photos whose files were deleted from MinIO while their records stayed (2026-12-16: two
 * pulse photos lost their files when a dev fixture that borrowed their keys was deleted through the app). From the
 * ORIGINAL files: each is matched to its record by the stored sha256 hash, then the app's own pipeline
 * (uploadPhotoToStorage) writes every variant under the record's existing keys (same session, same photo folder);
 * profile crops follow the record's focal point. The records are not changed. Dry run by default.
 *
 *     npx tsx scripts/restore-media-files-2026-12.ts <tenant> <file> [<file> …] [--apply]
 */

import dotenv from "dotenv";
import fs from "fs";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const [TENANT, ...files] = args.filter((a) => !a.startsWith("--"));
if (!TENANT || !files.length) {
  console.error("usage: npx tsx scripts/restore-media-files-2026-12.ts <tenant> <file> [<file> …] [--apply]");
  process.exit(1);
}
dotenv.config({ path: ".env.production" });

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { computeSha256 } = await import("../src/lib/image-hash");
  const { uploadPhotoToStorage, regenerateProfileVariants } = await import("../src/lib/media-upload");
  type Variants = Record<string, string>;

  await runWithTenant(TENANT!, async () => {
    for (const path of files) {
      const buffer = fs.readFileSync(path);
      const hash = computeSha256(buffer);
      const item = await prisma.mediaItem.findFirst({ where: { hash }, select: { id: true, filename: true, sessionId: true, variants: true, focalX: true, focalY: true } });
      if (!item) { console.log(`✗ ${path}: no record with this file's hash (${hash.slice(0, 12)}…) — not the original`); continue; }
      const v = (item.variants ?? {}) as Variants;
      // the record's photo folder: session/<sessionId>/<photo>/<variant>.webp
      const parts = (v.master_4000 ?? Object.values(v)[0] ?? "").split("/");
      if (parts.length < 4) { console.log(`✗ ${item.filename}: its keys have no folder to restore into`); continue; }
      const [entityType, entityId, photoId] = parts;
      console.log(`${apply ? "→" : "·"} ${item.filename} (${item.id}) ← ${path} · ${Object.keys(v).length} variants under ${entityType}/${entityId}/${photoId}/`);
      if (!apply) continue;
      const r = await uploadPhotoToStorage(buffer, "image/jpeg", entityType!, entityId!, photoId!);
      const missing = Object.entries(v).filter(([name, key]) => (r.variants as Variants)[name] !== key).map(([name]) => name);
      if (item.focalX != null && item.focalY != null) await regenerateProfileVariants(r.variants, r.originalWidth, r.originalHeight, item.focalX, item.focalY);
      console.log(`  written: ${Object.keys(r.variants).length}${missing.length ? ` · NOT rewritten (other name or size): ${missing.join(", ")}` : " · every key as before"}`);
    }
  });
  console.log(apply ? "\nAPPLIED" : "\ndry run — nothing written; add --apply");
  process.exit(0);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
