'use client'

import type { ClipFolder, VideoClip } from '@sportgment/backend/clips'
import { Button, Dialog, Input, Label, SizableText, XStack, YStack } from '@sportgment/ui'
import { useId, useState, useTransition } from 'react'
import { deleteClip, updateClip } from '@/app/clips/actions'
import { clipLength, clipTime, folderPath, folderTree } from '@/lib/clip-format'
import styles from './ClipPlayer.module.css'

type ClipPlayerProps = {
  clips: VideoClip[]
  /** The open clip's index in `clips`, or null when closed. */
  index: number | null
  onIndexChange: (index: number | null) => void
  folders: ClipFolder[]
  canManage: boolean
  /** Return focus to what opened the player. */
  onClosed: () => void
}

type Mode = 'none' | 'rename' | 'move' | 'delete'

/**
 * A clip in a dialog (Tamagui Dialog: portal, focus trap, Escape), with previous and next.
 * Coaches and staff can rename, move and delete it here.
 */
export function ClipPlayer({ clips, index, onIndexChange, folders, canManage, onClosed }: ClipPlayerProps) {
  // A clip that was moved or deleted is gone from `clips`: the dialog closes.
  const clip = index !== null ? clips[index] : undefined

  const go = (delta: number) => {
    if (index === null) return
    const next = index + delta
    if (next >= 0 && next < clips.length) onIndexChange(next)
  }

  return (
    <Dialog modal open={!!clip} onOpenChange={(open) => !open && onIndexChange(null)}>
      <Dialog.Portal>
        <Dialog.Overlay key="overlay" bg="shadow-7" />
        <Dialog.Content
          key="content"
          w="94%"
          maxW={1040}
          maxH="95vh"
          overflowY="auto"
          overflowX="hidden"
          p="4"
          gap="3"
          onCloseAutoFocus={(details) => {
            details.cancel()
            onClosed()
          }}
          onKeyDown={(event: { key: string; target: EventTarget; preventDefault: () => void }) => {
            const inField = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement
            if (inField || event.target instanceof HTMLVideoElement) return
            if (event.key === 'ArrowLeft') {
              event.preventDefault()
              go(-1)
            } else if (event.key === 'ArrowRight') {
              event.preventDefault()
              go(1)
            }
          }}
        >
          {clip && index !== null ? (
            <>
              <XStack justify="space-between" items="center" gap="3">
                <Dialog.Title fontSize="xl" fontWeight="700" m="0">
                  {clip.name}
                </Dialog.Title>
                <Dialog.Close asChild>
                  <Button size="sm" variant="quiet" aria-label="Close clip">
                    ✕
                  </Button>
                </Dialog.Close>
              </XStack>

              <video
                key={clip.id}
                className={styles.video}
                src={`/api/clips/${clip.id}/video`}
                poster={`/api/clips/${clip.id}/thumbnail`}
                controls
                autoPlay
                playsInline
              />

              <Dialog.Description color="color-10" m="0">
                {clipLength(clip.durationSeconds)}, from {clip.sourceFileName} at {clipTime(clip.sourceStart, true)}
              </Dialog.Description>

              <XStack justify="space-between" items="center" gap="3">
                <Button size="sm" variant="outlined" disabled={index === 0} onPress={() => go(-1)}>
                  Previous clip
                </Button>
                <SizableText color="color-10" aria-live="polite">
                  {index + 1} of {clips.length}
                </SizableText>
                <Button size="sm" variant="outlined" disabled={index === clips.length - 1} onPress={() => go(1)}>
                  Next clip
                </Button>
              </XStack>

              {canManage ? (
                // Keyed by clip: the form starts closed for each clip.
                <ClipActions key={clip.id} clip={clip} folders={folders} onGone={() => onIndexChange(null)} />
              ) : null}
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}

/** Rename, move and delete one clip (coaches, staff, admins). */
function ClipActions({ clip, folders, onGone }: { clip: VideoClip; folders: ClipFolder[]; onGone: () => void }) {
  const id = useId()
  const [mode, setMode] = useState<Mode>('none')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const submit = () => {
    setError('')
    startTransition(async () => {
      const result =
        mode === 'rename'
          ? await updateClip(clip.id, { name: value })
          : mode === 'move'
            ? await updateClip(clip.id, { folderId: value })
            : await deleteClip(clip.id)
      if (!result.ok) return setError(result.error)
      setMode('none')
      if (mode !== 'rename') onGone()
    })
  }

  return (
                <YStack gap="3" pt="3" borderTopWidth={1} borderColor="border-color">
                  <XStack gap="2" flexWrap="wrap">
                    <Button
                      size="xs"
                      variant="outlined"
                      onPress={() => {
                        setMode('rename')
                        setValue(clip.name)
                      }}
                    >
                      Rename
                    </Button>
                    <Button
                      size="xs"
                      variant="outlined"
                      onPress={() => {
                        setMode('move')
                        setValue(clip.folderId)
                      }}
                    >
                      Move
                    </Button>
                    <Button size="xs" variant="outlined" onPress={() => setMode('delete')}>
                      Delete
                    </Button>
                  </XStack>
                  {mode !== 'none' ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        submit()
                      }}
                    >
                      <YStack gap="2" maxW={520}>
                        {mode === 'rename' ? (
                          <>
                            <Label htmlFor={`${id}-name`} m="0">
                              Clip name
                            </Label>
                            <Input id={`${id}-name`} value={value} onChangeText={setValue} autoFocus maxLength={100} />
                          </>
                        ) : mode === 'move' ? (
                          <>
                            <label htmlFor={`${id}-folder`}>
                              <SizableText fontWeight="600">Move to folder</SizableText>
                            </label>
                            <select
                              id={`${id}-folder`}
                              className={styles.select}
                              value={value}
                              onChange={(e) => setValue(e.target.value)}
                              autoFocus
                            >
                              {folderTree(folders).map((f) => (
                                <option key={f.id} value={f.id}>
                                  {folderPath(folders, f.id)}
                                </option>
                              ))}
                            </select>
                          </>
                        ) : (
                          <SizableText>Delete this clip? This can&apos;t be undone.</SizableText>
                        )}
                        {error ? (
                          <SizableText color="red-600" role="alert">
                            {error}
                          </SizableText>
                        ) : null}
                        <XStack gap="2">
                          <Button size="sm" type="submit" disabled={pending || (mode === 'rename' && !value.trim())}>
                            {mode === 'rename' ? 'Rename' : mode === 'move' ? 'Move' : 'Delete clip'}
                          </Button>
                          <Button size="sm" variant="quiet" onPress={() => setMode('none')}>
                            Cancel
                          </Button>
                        </XStack>
                      </YStack>
                    </form>
                  ) : null}
                </YStack>
  )
}
