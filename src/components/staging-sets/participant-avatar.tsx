'use client'

import { useState } from 'react'
import Image from 'next/image'
import { cn, getInitialsFromName } from '@/lib/utils'

export type ParticipantAvatarStatus = 'known' | 'candidate' | 'new'

export type ParticipantAvatarProps = {
  p: { name: string; status: ParticipantAvatarStatus; thumbnailUrl?: string | null }
  /** 48 px in the staged view, 40 px in the Shopping List */
  size?: 'md' | 'sm'
}

const STATUS_BORDER: Record<ParticipantAvatarStatus, string> = {
  known: 'border-emerald-500',
  candidate: 'border-amber-500',
  new: 'border-red-500',
}

// A credited person's round avatar, framed by how sure the match is (known · candidate · new) — the staged view's
// rows and the Shopping List (moved out of staging-set-row 2026-12-30).
export function ParticipantAvatar({ p, size = 'md' }: ParticipantAvatarProps) {
  const [imgError, setImgError] = useState(false)
  return (
    <div
      className={cn(
        'relative flex items-center justify-center overflow-hidden rounded-full border-2 bg-muted font-medium text-muted-foreground',
        size === 'md' ? 'h-12 w-12 text-sm' : 'h-10 w-10 text-xs',
        STATUS_BORDER[p.status],
      )}
    >
      {p.thumbnailUrl && !imgError ? (
        <Image
          src={p.thumbnailUrl}
          alt={p.name}
          fill
          className="object-cover"
          unoptimized
          sizes={size === 'md' ? '48px' : '40px'}
          onError={() => setImgError(true)}
        />
      ) : (
        getInitialsFromName(p.name)
      )}
    </div>
  )
}
