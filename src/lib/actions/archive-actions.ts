'use server'

import { withTenantFromHeaders, getCurrentTenantId } from '@/lib/tenant-context'
import { revalidatePath } from 'next/cache'
import { stepTimer } from '@/lib/stall-monitor'
import { prisma } from '@/lib/db'
import {
  toggleStagingSetMediaQueue,
  toggleSetMediaQueue,
  setShoppingStar,
  setShoppingPurchased,
  confirmArchiveFolderLink,
  rejectArchiveSuggestion,
  createStagingSetFromOrphan,
  getArchiveWorkspace,
  getArchiveChannelSummaries,
  reparseFolderNames,
  scanArchiveForAliases,
  deleteArchiveFolder,
  confirmVideoFile,
  unlinkArchiveFolder,
  runMatchingPassForItem,
  searchArchiveFolders,
} from '@/lib/services/archive-service'
import type { WorkspaceFilters, WorkspacePage, ChannelSummary, WorkspaceCounts, SearchFolderResult } from '@/lib/services/archive-service'
import { clearArchiveFolderCover } from '@/lib/services/archive-cover-service'
import { getArchiveKeyFolders, type ArchiveKeyView } from '@/lib/services/archive-key-service'
import { dismissArchiveUploadFailed } from '@/lib/services/archive-upload-failed'
import type { SimpleActionResult } from '@/lib/types'

/**
 * Drop a folder's cover thumbnail. The folder then satisfies the cover
 * worklist's "no cover" condition again, so the next archive-cover.ps1 run picks
 * it up — that is the entire refresh mechanism, and why the agent needs no
 * force flag that could re-upload the whole archive by accident.
 */
export async function clearArchiveCoverAction(folderId: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await clearArchiveFolderCover(folderId)
      revalidatePath('/archive')
      return { success: true }
    } catch (err) {
      console.error('clearArchiveCoverAction failed', err)
      return { success: false, error: err instanceof Error ? err.message : 'Failed to clear the cover' }
    }
  })
}

/** The dashboard's "did not upload" list for a set: seen, decided — clear it */
export async function dismissArchiveUploadFailedAction(setId: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await dismissArchiveUploadFailed(setId)
      revalidatePath('/')
      revalidatePath(`/sets/${setId}`)
      return { success: true }
    } catch (err) {
      console.error('dismissArchiveUploadFailedAction failed', err)
      return { success: false, error: err instanceof Error ? err.message : 'Failed to dismiss' }
    }
  })
}

// ─── Archive Workspace Data ───────────────────────────────────────────────────

export async function getArchiveItemsAction(filters: WorkspaceFilters): Promise<WorkspacePage> {
  return withTenantFromHeaders(() => getArchiveWorkspace(filters))
}

export async function getArchiveChannelSummariesAction(
  tab: 'all' | 'orphan' | 'linked',
  filters: Pick<WorkspaceFilters, 'isVideo' | 'search' | 'hasSuggestion' | 'tags'>,
): Promise<{ summaries: ChannelSummary[]; counts: WorkspaceCounts }> {
  return withTenantFromHeaders(() => getArchiveChannelSummaries(tab, filters))
}

// ─── Archive Link Actions ─────────────────────────────────────────────────────

export async function unlinkArchiveFolderAction(folderId: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await unlinkArchiveFolder(folderId)
      revalidatePath('/archive')
      revalidatePath('/sets')
      revalidatePath('/import')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to unlink archive folder', err)
      return { success: false, error: 'Failed to unlink archive folder' }
    }
  })
}

// ─── Media Queue Actions ──────────────────────────────────────────────────────

export async function toggleMediaQueueAction(
  id: string,
  type: 'staging' | 'set',
  priority?: number,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      if (type === 'staging') {
        await toggleStagingSetMediaQueue(id, priority)
        revalidatePath('/import')
      } else {
        await toggleSetMediaQueue(id, priority)
        revalidatePath('/sets')
      }
      revalidatePath('/shopping-list')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to update media queue', err)
      return { success: false, error: 'Failed to update media queue' }
    }
  })
}

/** ★ "must buy" on the Shopping List (2026-12-30 — replaces P1–P3) */
export async function setShoppingStarAction(
  id: string,
  type: 'staging' | 'set',
  starred: boolean,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setShoppingStar(id, type, starred)
      revalidatePath('/shopping-list')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to set the star', err)
      return { success: false, error: 'Failed to set the star' }
    }
  })
}

/** "Bought" on the Shopping List — it waits for the archive */
export async function setShoppingPurchasedAction(
  id: string,
  type: 'staging' | 'set',
  purchased: boolean,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await setShoppingPurchased(id, type, purchased)
      revalidatePath('/shopping-list')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to mark as bought', err)
      return { success: false, error: 'Failed to mark as bought' }
    }
  })
}

export async function updateQueueNoteAction(
  id: string,
  type: 'staging' | 'set',
  notes: string | null,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      if (type === 'staging') {
        await prisma.stagingSet.update({ where: { id }, data: { notes } })
      } else {
        await prisma.set.update({ where: { id }, data: { notes } })
      }
      revalidatePath('/shopping-list')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to save note', err)
      return { success: false, error: 'Failed to save note' }
    }
  })
}

// ─── Archive Workspace Actions ────────────────────────────────────────────────

export async function confirmArchiveFolderLinkAction(
  folderId: string,
  setId: string,
  type: 'set' | 'staging',
): Promise<SimpleActionResult> {
  // Sometimes this click hangs and then goes through — log where the time went
  const timer = stepTimer(`link folder ${folderId} → ${type} ${setId}`)
  return withTenantFromHeaders(async () => {
    try {
      timer.step('tenant')
      await confirmArchiveFolderLink(folderId, setId, type, timer.step)
      revalidatePath('/archive')
      revalidatePath('/import')
      revalidatePath('/staging-sets')
      revalidatePath('/sets')
      revalidatePath('/shopping-list')
      if (type === 'set') {
        revalidatePath(`/sets/${setId}`)
      }
      timer.step('revalidate')
      timer.done()
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to confirm link', err)
      return { success: false, error: 'Failed to confirm link' }
    }
  })
}

/** The folders sharing a staged set's day and channel, and its near misses. */
export async function getArchiveKeyFoldersAction(stagingSetId: string): Promise<ArchiveKeyView | null> {
  return withTenantFromHeaders(async () => {
    try {
      return await getArchiveKeyFolders(stagingSetId, getCurrentTenantId())
    } catch (err) {
      console.error('[archive-actions] Failed to load the folders for an archive key', err)
      return null
    }
  })
}

export async function rejectArchiveSuggestionAction(
  folderId: string,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await rejectArchiveSuggestion(folderId)
      revalidatePath('/archive')
      revalidatePath('/import')
      revalidatePath('/staging-sets')
      revalidatePath('/sets')
      revalidatePath('/shopping-list')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to reject suggestion', err)
      return { success: false, error: 'Failed to reject suggestion' }
    }
  })
}

export async function createStagingSetFromOrphanAction(
  folderId: string,
): Promise<{ success: boolean; stagingSetId?: string; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const { stagingSetId } = await createStagingSetFromOrphan(folderId)
      revalidatePath('/archive')
      revalidatePath('/import')
      return { success: true, stagingSetId }
    } catch (err) {
      console.error('[archive-actions] Failed to create staging set', err)
      return { success: false, error: 'Failed to create staging set' }
    }
  })
}

export async function reparseFolderNamesAction(): Promise<{ success: boolean; updated?: number; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const tenant = getCurrentTenantId()
      const { updated } = await reparseFolderNames(tenant)
      revalidatePath('/archive')
      return { success: true, updated }
    } catch (err) {
      console.error('[archive-actions] Failed to re-parse folder names', err)
      return { success: false, error: 'Failed to re-parse folder names' }
    }
  })
}

export async function scanArchiveForAliasesAction(): Promise<{ success: boolean; updated?: number; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const tenant = getCurrentTenantId()
      const { updated } = await scanArchiveForAliases(tenant)
      revalidatePath('/archive')
      return { success: true, updated }
    } catch (err) {
      console.error('[archive-actions] Failed to scan archive for aliases', err)
      return { success: false, error: 'Failed to scan archive for aliases' }
    }
  })
}

export async function deleteArchiveFolderAction(id: string): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await deleteArchiveFolder(id)
      revalidatePath('/archive')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to delete archive folder record', err)
      return { success: false, error: 'Failed to delete archive folder record' }
    }
  })
}

// ─── Per-Item Archive Search & Re-Match ──────────────────────────────────────

export async function searchArchiveFoldersAction(
  query: string,
  isVideo: boolean,
): Promise<SearchFolderResult[]> {
  return withTenantFromHeaders(() => {
    const tenant = getCurrentTenantId()
    return searchArchiveFolders(query, isVideo, tenant)
  })
}

export async function rematchItemAction(
  id: string,
  type: 'staging' | 'set',
): Promise<{ matched: boolean; confidence?: 'HIGH' | 'MEDIUM'; error?: string }> {
  return withTenantFromHeaders(async () => {
    try {
      const tenant = getCurrentTenantId()
      const result = await runMatchingPassForItem(id, type, tenant)
      // The caller may be any of the three surfaces that show an archive link,
      // not just the queue this was first written for.
      revalidatePath('/shopping-list')
      revalidatePath('/staging-sets')
      revalidatePath(type === 'set' ? `/sets/${id}` : '/sets')
      return result
    } catch (err) {
      console.error('[archive-actions] Failed to run matching pass', err)
      return { matched: false, error: 'Failed to run matching pass' }
    }
  })
}

// ─── Video File Confirmation ──────────────────────────────────────────────────

export async function confirmVideoFileAction(
  archiveLinkId: string,
  filename: string,
): Promise<SimpleActionResult> {
  return withTenantFromHeaders(async () => {
    try {
      await confirmVideoFile(archiveLinkId, filename)
      revalidatePath('/archive')
      revalidatePath('/sets')
      revalidatePath('/staging-sets')
      revalidatePath('/import')
      return { success: true }
    } catch (err) {
      console.error('[archive-actions] Failed to confirm video file', err)
      return { success: false, error: 'Failed to confirm video file' }
    }
  })
}
