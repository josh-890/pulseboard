'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { updateQueueNoteAction } from '@/lib/actions/archive-actions'

export type ShoppingNoteEditorProps = {
  itemId: string
  type: 'staging' | 'set'
  initialNote: string | null
  onSaved: (note: string | null) => void
}

// A set's note on the Shopping List — saved on blur (taken over from the old media-queue list, 2026-12-30)
export function ShoppingNoteEditor({ itemId, type, initialNote, onSaved }: ShoppingNoteEditorProps) {
  const [value, setValue] = useState(initialNote ?? '')
  const [saving, setSaving] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { ref.current?.focus() }, [])

  async function handleBlur() {
    const trimmed = value.trim() || null
    if (trimmed === (initialNote ?? null)) return
    setSaving(true)
    await updateQueueNoteAction(itemId, type, trimmed)
    onSaved(trimmed)
    setSaving(false)
  }

  return (
    <div className="pt-1.5">
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={handleBlur}
        placeholder="Add a note…"
        aria-label="Note"
        rows={2}
        className={cn(
          'w-full resize-none rounded-lg border border-input bg-background/60 px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/50',
          'focus:outline-none focus:ring-1 focus:ring-primary/50',
          saving && 'opacity-60',
        )}
      />
    </div>
  )
}
