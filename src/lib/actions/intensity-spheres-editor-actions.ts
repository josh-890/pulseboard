"use server";

import { revalidatePath } from "next/cache";
import { withTenantFromHeaders } from "@/lib/tenant-context";
import type { Sphere } from "@/lib/intensity-spheres";
import type { EditActionResult } from "@/lib/intensity-spheres-editor";
import {
  createBoundary,
  createFilling,
  createStep,
  createStrand,
  deleteBoundary,
  deleteFilling,
  deleteStep,
  deleteStrand,
  getFillingUsage,
  getStepUsage,
  moveFilling,
  moveStep,
  moveStrand,
  updateBoundary,
  updateFilling,
  updateStep,
  updateStrand,
  type StepPatch,
  type StrandPatch,
} from "@/lib/services/intensity-spheres-editor-service";

// The spheres catalogue editor (ADR-0036 round 6, S4). Each action revalidates the whole app: values move everywhere.

async function run(fn: () => Promise<Partial<EditActionResult> | void>): Promise<EditActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const out = (await fn()) ?? {};
      revalidatePath("/", "layout");
      return { success: true, ...out };
    } catch (e) {
      console.error("[spheres-editor]", e);
      const msg = e instanceof Error ? e.message : "Could not save";
      return { success: false, error: /Unique constraint/i.test(msg) ? "That name is taken" : msg.split("\n").at(-1) };
    }
  });
}

export async function createStrandAction(input: { sphere: Sphere; name: string; kind: "STEPS" | "OPENINGS" | "PLACES" }) {
  return run(async () => ({ id: (await createStrand(input)).id }));
}
export async function updateStrandAction(id: string, patch: StrandPatch) {
  return run(() => updateStrand(id, patch));
}
export async function moveStrandAction(id: string, dir: -1 | 1) {
  return run(() => moveStrand(id, dir));
}
export async function deleteStrandAction(id: string) {
  return run(() => deleteStrand(id));
}

export async function createStepAction(strandId: string, input: { code: string; name: string }) {
  return run(async () => ({ id: (await createStep(strandId, input)).id }));
}
export async function updateStepAction(id: string, patch: StepPatch) {
  return run(() => updateStep(id, patch));
}
export async function moveStepAction(id: string, toIndex: number) {
  return run(() => moveStep(id, toIndex));
}
export async function getStepUsageAction(id: string) {
  return run(async () => ({ usage: await getStepUsage(id) }));
}
export async function deleteStepAction(id: string, moveToId: string | null) {
  return run(() => deleteStep(id, moveToId));
}

export async function createBoundaryAction(input: { sphere: Sphere; value: number; title: string }) {
  return run(() => createBoundary(input));
}
export async function updateBoundaryAction(id: string, patch: { value?: number; title?: string; description?: string | null }) {
  return run(() => updateBoundary(id, patch));
}
export async function deleteBoundaryAction(id: string) {
  return run(() => deleteBoundary(id));
}

export async function createFillingAction(input: { name: string; loadPoints: number }) {
  return run(() => createFilling(input));
}
export async function updateFillingAction(id: string, patch: { name?: string; loadPoints?: number }) {
  return run(() => updateFilling(id, patch));
}
export async function moveFillingAction(id: string, dir: -1 | 1) {
  return run(() => moveFilling(id, dir));
}
export async function getFillingUsageAction(id: string) {
  return run(async () => ({ usage: await getFillingUsage(id) }));
}
export async function deleteFillingAction(id: string, moveToId: string | null) {
  return run(() => deleteFilling(id, moveToId));
}
