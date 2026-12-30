'use client'

import { useCallback, useState } from 'react'
import Image from 'next/image'
import { Camera, Film, RotateCcw } from 'lucide-react'
import { useHoverImagePreview, HoverImagePreview } from '@/components/shared/hover-image-preview'

export type CoverThumbnailProps = {
  coverImageUrl: string | null
  title: string
  isVideo: boolean
  imgError: boolean
  onImgError: () => void
  /** with onRotated: a Rotate button on hover (the staged view) */
  stagingSetId?: string
  onRotated?: (newUrl: string) => void
}

// A set's cover, 56 × 80, with the big preview on hover — the staged view's rows and the Shopping List
// (moved out of staging-set-row 2026-12-30 so both show a set the same way).
export function CoverThumbnail({
  coverImageUrl,
  title,
  isVideo,
  imgError,
  onImgError,
  stagingSetId,
  onRotated,
}: CoverThumbnailProps) {
  // Shared with the archive tree's cover thumbnail so the two behave identically.
  const { ref: thumbRef, hover, pos, show: showPreview, hide: hidePreview } =
    useHoverImagePreview(coverImageUrl)
  const [isRotating, setIsRotating] = useState(false)

  const handleRotate = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!stagingSetId || !onRotated) return
    setIsRotating(true)
    try {
      const res = await fetch(`/api/staging-sets/${stagingSetId}/cover`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ degrees: 90 }),
      })
      const data = await res.json() as { url?: string }
      if (data.url) onRotated(data.url)
    } finally {
      setIsRotating(false)
    }
  }, [stagingSetId, onRotated])

  return (
    <div
      ref={thumbRef}
      className="relative h-[80px] w-[56px] shrink-0 overflow-hidden rounded-lg bg-muted/30"
      onMouseEnter={showPreview}
      onMouseLeave={hidePreview}
    >
      {coverImageUrl && !imgError ? (
        <>
          <Image
            src={coverImageUrl}
            alt={title}
            fill
            className="object-contain"
            unoptimized
            sizes="56px"
            onError={onImgError}
          />
          {hover && pos && <HoverImagePreview url={coverImageUrl} alt={title} pos={pos} />}
          {/* Rotate overlay — lives on the thumbnail itself so mouse never leaves */}
          {hover && stagingSetId && onRotated && (
            <div className="absolute inset-x-0 bottom-0 flex justify-center bg-black/50 py-1">
              <button
                onClick={handleRotate}
                disabled={isRotating}
                title="Rotate 90° CCW"
                className="flex items-center gap-1 text-[11px] text-white hover:text-amber-300 disabled:opacity-40"
              >
                <RotateCcw size={11} className={isRotating ? 'animate-spin' : ''} />
                Rotate
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted-foreground/20">
          {isVideo ? <Film size={20} /> : <Camera size={20} />}
        </div>
      )}
    </div>
  )
}

