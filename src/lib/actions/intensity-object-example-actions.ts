"use server";

import { revalidatePath } from "next/cache";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import {
  addObjectExample,
  getObjectExamples,
  moveObjectExample,
  removeObjectExample,
} from "@/lib/services/intensity-object-example-service";

// An intensity object's examples (2026-12-08). No type exports from a "use server" file.

type Result = { success: true } | { success: false; error: string };

async function run(what: string, fn: () => Promise<void>): Promise<Result> {
  return withTenantFromHeaders(async () => {
    try {
      await fn();
      revalidatePath("/settings/catalogs/intensity");
      return { success: true };
    } catch (err) {
      console.error(`[object-example] ${what} failed`, err);
      return { success: false, error: err instanceof Error ? err.message : `Could not ${what}` };
    }
  });
}

export async function getObjectExamplesAction(objectId: string) {
  return withTenantFromHeaders(() => getObjectExamples(objectId));
}

/** `box` — around the object, as fractions of the photo */
export async function addObjectExampleAction(objectId: string, mediaItemId: string, box: { x: number; y: number; w: number; h: number }) {
  return run("add the example", () => addObjectExample(objectId, mediaItemId, box));
}

export async function moveObjectExampleAction(id: string, dir: -1 | 1) {
  return run("move the example", () => moveObjectExample(id, dir));
}

export async function removeObjectExampleAction(id: string) {
  return run("remove the example", () => removeObjectExample(id));
}
