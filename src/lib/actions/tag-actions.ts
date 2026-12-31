"use server";

import { withTenantFromHeaders } from "@/lib/tenant-context";
import { revalidatePath } from "next/cache";
import { getTagFacets, resolveTagFilterParam, type TagFacetGroup } from "@/lib/services/tag-filter-service";
import {
  createTagGroup,
  updateTagGroup,
  deleteTagGroup,
  reorderTagGroups,
  createTagDefinition,
  updateTagDefinition,
  deleteTagDefinition,
  mergeTagDefinitions,
  reorderTagDefinitions,
  createTagAlias,
  deleteTagAlias,
  findTagNameClashes,
  setExtraParents,
} from "@/lib/services/tag-service";
import type { TagNameClash } from "@/lib/tag-names";
import {
  checkTagMove,
  deleteTags,
  moveTagsToGroup,
  setTagsParent,
  type TagMoveCheck,
  type TagMoveConflict,
} from "@/lib/services/tag-manage-service";
import {
  addTagsToEntity,
  removeTagsFromEntity,
  setEntityTags,
  bulkAddTagsToEntities,
  bulkRemoveTagsFromEntities,
} from "@/lib/services/entity-tag-service";
import type { TaggableEntity } from "@/lib/services/entity-tag-service";
import { getMarkTags, type MarkTags } from "@/lib/services/media-mark-service";
import {
  createSlotSet,
  deleteSlotSet,
  renameSlotSet,
  setActiveSlotSet,
  setSlot,
} from "@/lib/services/tag-slot-service";
import {
  createTagGroupSchema,
  updateTagGroupSchema,
  createTagDefinitionSchema,
  updateTagDefinitionSchema,
  createTagAliasSchema,
  type CreateTagGroupInput,
  type UpdateTagGroupInput,
  type CreateTagDefinitionInput,
  type UpdateTagDefinitionInput,
} from "@/lib/validations/tag";

type SimpleActionResult = { success: boolean; error?: string };

// ─── Group CRUD ─────────────────────────────────────────────────────────────

export async function createTagGroupAction(input: CreateTagGroupInput): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const data = createTagGroupSchema.parse(input);
      await createTagGroup(data);
      revalidatePath("/settings");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to create tag group" };
    }

  });
}

export async function updateTagGroupAction(
  id: string,
  data: UpdateTagGroupInput,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const validated = updateTagGroupSchema.parse(data);
      await updateTagGroup(id, validated);
      revalidatePath("/settings");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to update tag group" };
    }

  });
}

export async function deleteTagGroupAction(id: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await deleteTagGroup(id);
      revalidatePath("/settings");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to delete tag group" };
    }

  });
}

export async function reorderTagGroupsAction(orderedIds: string[]): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await reorderTagGroups(orderedIds);
      revalidatePath("/settings");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to reorder groups" };
    }

  });
}

// ─── Definition CRUD ────────────────────────────────────────────────────────

export async function createTagDefinitionAction(
  input: CreateTagDefinitionInput,
): Promise<SimpleActionResult & { id?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const data = createTagDefinitionSchema.parse(input);
      const tag = await createTagDefinition(data);
      revalidatePath("/settings");
      return { success: true, id: tag.id };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to create tag" };
    }

  });
}

export async function updateTagDefinitionAction(
  id: string,
  data: UpdateTagDefinitionInput,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      const validated = updateTagDefinitionSchema.parse(data);
      await updateTagDefinition(id, validated);
      revalidatePath("/settings");
      revalidatePath("/tags", "layout");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to update tag" };
    }

  });
}

/** A tag's further parents beside its own parent — what it implies (2026-12-31, the /tags inspector) */
export async function setTagExtraParentsAction(tagId: string, parentIds: string[]): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setExtraParents(tagId, parentIds);
      revalidatePath("/tags", "layout");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to save what the tag implies" };
    }
  });
}

export async function deleteTagDefinitionAction(id: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await deleteTagDefinition(id);
      revalidatePath("/settings");
      revalidatePath("/tags", "layout");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to delete tag" };
    }

  });
}

export async function mergeTagDefinitionsAction(
  sourceIds: string[],
  targetId: string,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await mergeTagDefinitions(sourceIds, targetId);
      revalidatePath("/settings");
      revalidatePath("/tags", "layout");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to merge tags" };
    }

  });
}

export async function reorderTagDefinitionsAction(orderedIds: string[]): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await reorderTagDefinitions(orderedIds);
      revalidatePath("/settings");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to reorder tags" };
    }

  });
}

// ─── Inline Tag Creation ────────────────────────────────────────────────────

/**
 * Create a tag from the picker/palette while tagging. Active at once (no
 * pending review — ADR-0033); the caller names the group. Apply it to the
 * entity with the usual add action afterwards.
 */
export async function createInlineTagAction(
  groupId: string,
  name: string,
): Promise<SimpleActionResult & { id?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const data = createTagDefinitionSchema.parse({ groupId, name: name.trim() });
      const tag = await createTagDefinition(data);
      revalidatePath("/settings");
      return { success: true, id: tag.id };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to create tag" };
    }
  });
}

// ─── Alias CRUD ─────────────────────────────────────────────────────────────

export async function createTagAliasAction(
  tagDefinitionId: string,
  name: string,
): Promise<SimpleActionResult & { id?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const data = createTagAliasSchema.parse({ tagDefinitionId, name });
      const alias = await createTagAlias(data.tagDefinitionId, data.name);
      revalidatePath("/settings");
      return { success: true, id: alias.id };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to create alias" };
    }

  });
}

export async function deleteTagAliasAction(id: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await deleteTagAlias(id);
      revalidatePath("/settings");
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to delete alias" };
    }

  });
}

// ─── Entity Tagging ─────────────────────────────────────────────────────────

function revalidateEntity(entityType: TaggableEntity, entityId: string) {
  switch (entityType) {
    case "PERSON":
      revalidatePath("/people");
      revalidatePath(`/people/${entityId}`);
      break;
    case "SESSION":
      revalidatePath(`/sessions/${entityId}`);
      break;
    case "MEDIA_ITEM":
      break;
    case "SET":
      revalidatePath("/sets");
      revalidatePath(`/sets/${entityId}`);
      break;
    case "PROJECT":
      revalidatePath("/projects");
      revalidatePath(`/projects/${entityId}`);
      break;
    case "ARCHIVE_FOLDER":
      revalidatePath("/archive");
      revalidatePath("/staging-sets");
      break;
    case "CHANNEL":
    case "LABEL":
    case "ARTIST":
      revalidatePath(`/${entityType.toLowerCase()}s/${entityId}`);
      break;
  }
}

export async function addTagsToEntityAction(
  entityType: TaggableEntity,
  entityId: string,
  tagDefinitionIds: string[],
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await addTagsToEntity(entityType, entityId, tagDefinitionIds, "MANUAL");
      revalidateEntity(entityType, entityId);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to add tags" };
    }

  });
}

export async function removeTagsFromEntityAction(
  entityType: TaggableEntity,
  entityId: string,
  tagDefinitionIds: string[],
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await removeTagsFromEntity(entityType, entityId, tagDefinitionIds);
      revalidateEntity(entityType, entityId);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to remove tags" };
    }

  });
}

export async function setEntityTagsAction(
  entityType: TaggableEntity,
  entityId: string,
  tagDefinitionIds: string[],
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setEntityTags(entityType, entityId, tagDefinitionIds, "MANUAL");
      revalidateEntity(entityType, entityId);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to set tags" };
    }

  });
}

// ─── Bulk Entity Tagging ────────────────────────────────────────────────────

function revalidateBrowse(entityType: TaggableEntity) {
  switch (entityType) {
    case "PERSON":
      revalidatePath("/people");
      break;
    case "SESSION":
      revalidatePath("/sessions");
      break;
    case "SET":
      revalidatePath("/sets");
      break;
    case "PROJECT":
      revalidatePath("/projects");
      break;
    case "ARCHIVE_FOLDER":
      revalidatePath("/archive");
      revalidatePath("/staging-sets");
      break;
    case "CHANNEL":
    case "LABEL":
    case "ARTIST":
      revalidatePath(`/${entityType.toLowerCase()}s`);
      break;
    case "MEDIA_ITEM":
      break;
  }
}

export async function bulkAddTagsToEntitiesAction(
  entityType: TaggableEntity,
  entityIds: string[],
  tagDefinitionIds: string[],
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await bulkAddTagsToEntities(entityType, entityIds, tagDefinitionIds, "MANUAL");
      revalidateBrowse(entityType);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to bulk add tags" };
    }

  });
}

export async function bulkRemoveTagsFromEntitiesAction(
  entityType: TaggableEntity,
  entityIds: string[],
  tagDefinitionIds: string[],
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await bulkRemoveTagsFromEntities(entityType, entityIds, tagDefinitionIds);
      revalidateBrowse(entityType);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to bulk remove tags" };
    }

  });
}

// ─── Quick-tag slot sets (S3) ───────────────────────────────────────────────

export async function setSlotAction(
  slotSetId: string,
  position: number,
  tagDefinitionId: string | null,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setSlot(slotSetId, position, tagDefinitionId);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to set slot" };
    }
  });
}

export async function createSlotSetAction(name: string): Promise<SimpleActionResult & { id?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      if (!name.trim()) return { success: false, error: "Name required" };
      const id = await createSlotSet(name);
      return { success: true, id };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to create slot set" };
    }
  });
}

export async function renameSlotSetAction(id: string, name: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      if (!name.trim()) return { success: false, error: "Name required" };
      await renameSlotSet(id, name);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to rename slot set" };
    }
  });
}

export async function deleteSlotSetAction(id: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await deleteSlotSet(id);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to delete slot set" };
    }
  });
}

export async function setActiveSlotSetAction(id: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setActiveSlotSet(id);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to switch slot set" };
    }
  });
}

// ─── Filter feedback (client-managed browsers) ─────────────────────────────

/**
 * What a tag query cannot do — parse errors, names no tag answers to, predicates
 * the browser cannot answer — for browsers that filter in the client
 * (/archive, /staging-sets) and so do not get the problems from the page.
 */
export async function getTagFilterProblemsAction(text: string, entityType: TaggableEntity): Promise<string[]> {
  return withTenantFromHeaders(async () => (await resolveTagFilterParam(text, entityType))?.problems ?? []);
}

/** The facet panel's groups + counts, for client-rendered browsers (/staging-sets) */
export async function getTagFacetsAction(entityType: TaggableEntity): Promise<TagFacetGroup[]> {
  return withTenantFromHeaders(() => getTagFacets(entityType));
}

/** Tags a name would collide with — for the naming hint while creating or renaming */
export async function findTagNameClashesAction(name: string, excludeId?: string): Promise<TagNameClash[]> {
  return withTenantFromHeaders(() => findTagNameClashes(name, { excludeId }));
}

// ─── Catalogue management (/tags, 2026-10-10) ──────────────────────────────

const revalidateCatalogue = () => {
  revalidatePath("/tags", "layout");
  revalidatePath("/settings");
};

/** What stands in the way of a move — read only, for the move dialog */
export async function checkTagMoveAction(tagIds: string[], groupId: string, withSubTags = true): Promise<TagMoveCheck> {
  return withTenantFromHeaders(() => checkTagMove(tagIds, groupId, { withSubTags }));
}

export async function moveTagsToGroupAction(
  tagIds: string[],
  groupId: string,
  withSubTags = true,
): Promise<SimpleActionResult & { moved?: number; conflicts?: TagMoveConflict[] }> {
  return withTenantFromHeaders(async () => {
    try {
      const r = await moveTagsToGroup(tagIds, groupId, { withSubTags });
      if ("conflicts" in r) return { success: false, error: "The move has conflicts", conflicts: r.conflicts };
      revalidateCatalogue();
      return { success: true, moved: r.moved };
    } catch (e) {
      console.error("[tags] move failed", e);
      return { success: false, error: e instanceof Error ? e.message : "Failed to move tags" };
    }
  });
}

export async function setTagsParentAction(tagIds: string[], parentId: string | null): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setTagsParent(tagIds, parentId);
      revalidateCatalogue();
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Failed to set the parent" };
    }
  });
}

export async function deleteTagsAction(tagIds: string[]): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await deleteTags(tagIds);
      revalidateCatalogue();
      return { success: true };
    } catch (e) {
      console.error("[tags] delete failed", e);
      return { success: false, error: e instanceof Error ? e.message : "Failed to delete tags" };
    }
  });
}

/** The `iconic` and `outtake` tags the photo marks toggle (created on first use) */
export async function getMarkTagsAction(): Promise<MarkTags> {
  return withTenantFromHeaders(() => getMarkTags());
}
