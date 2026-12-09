'use client'

import type { ClipFolder, VideoClip } from '@sportgment/backend/clips'
import { Button, H1, Image, Input, Label, Paragraph, SizableText, XStack, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { useId, useMemo, useRef, useState, useTransition } from 'react'
import { createFolder, deleteFolder, updateFolder } from '@/app/clips/actions'
import { ClipPlayer } from '@/components/ClipPlayer'
import { FolderTree } from '@/components/FolderTree'
import { clipLength, folderPath, folderTree, subtreeIds } from '@/lib/clip-format'
import styles from './ClipLibrary.module.css'

type ClipLibraryProps = {
  folders: ClipFolder[]
  clips: VideoClip[]
  /** Coaches, staff and admins: create, rename, move and delete. Players only watch. */
  canManage: boolean
  canCut: boolean
  teamId?: string
  storage: 'ready' | 'disabled'
}

type FolderMode = 'none' | 'new' | 'rename' | 'move' | 'delete'

/** The team's clip library: folders on the left, the selected folder's clips on the right. */
export function ClipLibrary({ folders, clips, canManage, canCut, teamId, storage }: ClipLibraryProps) {
  const id = useId()
  const firstFolder = folderTree(folders)[0]?.id ?? null
  const [chosenId, setSelectedId] = useState<string | null>(firstFolder)
  // A deleted or vanished folder falls back to the first one.
  const selectedId = folders.some((f) => f.id === chosenId) ? chosenId : firstFolder
  const [playing, setPlaying] = useState<number | null>(null)
  const [mode, setMode] = useState<FolderMode>('none')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const headingRef = useRef<HTMLDivElement>(null)
  /** The card that opened the player gets focus back when it closes. */
  const opener = useRef<HTMLElement | null>(null)

  const counts = useMemo(() => {
    const out: Record<string, number> = {}
    for (const clip of clips) out[clip.folderId] = (out[clip.folderId] ?? 0) + 1
    return out
  }, [clips])

  const selected = folders.find((f) => f.id === selectedId)
  const shown = clips.filter((c) => c.folderId === selectedId).sort((a, b) => a.name.localeCompare(b.name))

  const startMode = (next: FolderMode) => {
    setError('')
    setMode(next)
    setValue(next === 'rename' ? (selected?.name ?? '') : next === 'move' ? (selected?.parentId ?? '') : '')
  }

  const submitFolder = () => {
    setError('')
    startTransition(async () => {
      const result =
        mode === 'new'
          ? await createFolder({ teamId, parentId: selectedId, name: value })
          : mode === 'rename' && selected
            ? await updateFolder(selected.id, { name: value })
            : mode === 'move' && selected
              ? await updateFolder(selected.id, { parentId: value || null })
              : mode === 'delete' && selected
                ? await deleteFolder(selected.id)
                : ({ ok: false, error: 'Choose a folder first.' } as const)
      if (!result.ok) return setError(result.error)
      if (mode === 'new' && result.value && 'id' in result.value) setSelectedId(result.value.id)
      if (mode === 'delete') setSelectedId(selected?.parentId ?? null)
      setMode('none')
    })
  }

  const moveTargets = selected
    ? folderTree(folders).filter((f) => !subtreeIds(folders, selected.id).has(f.id))
    : []

  return (
    <YStack gap="6">
      <XStack justify="space-between" items="flex-end" gap="4" flexWrap="wrap">
        <YStack gap="2" maxW={720}>
          <H1 fontSize="6xl max-sm:5xl" lineHeight="6xl max-sm:5xl" fontWeight="800" m="0">
            Video clips
          </H1>
          <Paragraph color="color-10">
            Actions from our matches, sorted into folders.{' '}
            {canManage ? 'Coaches and staff cut, sort and rename them.' : 'Your coaches add new clips here.'}
          </Paragraph>
        </YStack>
        {canCut && storage === 'ready' ? (
          // The page's main action is a link (it opens a page), styled like PrimaryButton.
          <Link href="/clips/cut" className={styles.primaryLink}>
            Cut clips
          </Link>
        ) : null}
      </XStack>

      {storage === 'disabled' ? (
        <YStack p="4" bg="color-2" rounded="sm">
          <Paragraph m="0">Clip storage isn&apos;t set up on this deployment, so there are no clips to show.</Paragraph>
        </YStack>
      ) : folders.length === 0 ? (
        <YStack gap="3" p="5" borderWidth={1} borderColor="border-color" rounded="sm" maxW={640}>
          <SizableText fontWeight="700">No clips yet</SizableText>
          <Paragraph color="color-10" m="0">
            {canCut
              ? 'Open a match video in Cut clips, mark the actions and save them into folders.'
              : 'When your coaches save clips from a match, they appear here.'}
          </Paragraph>
        </YStack>
      ) : (
        <div className={styles.area}>
        <div className={styles.layout}>
          <YStack gap="3" render="nav" aria-label="Clip folders">
            <SizableText fontFamily="heading" fontSize="xl" fontWeight="700">
              Folders
            </SizableText>
            <FolderTree
              folders={folders}
              selectedId={selectedId}
              onSelect={(folderId) => {
                setSelectedId(folderId)
                setMode('none')
                headingRef.current?.focus()
              }}
              label="Folders"
              counts={counts}
            />
            {canManage ? (
              <XStack>
                <Button size="sm" variant="outlined" onPress={() => startMode('new')}>
                  New folder
                </Button>
              </XStack>
            ) : null}
          </YStack>

          <YStack gap="4" minW={0}>
            <XStack justify="space-between" items="center" gap="3" flexWrap="wrap">
              <div ref={headingRef} tabIndex={-1} className={styles.heading}>
                <SizableText render="h2" fontFamily="heading" fontSize="3xl" fontWeight="700" m="0">
                  {selected ? folderPath(folders, selected.id) : 'Clips'}
                </SizableText>
              </div>
              {canManage && selected ? (
                <XStack gap="2" flexWrap="wrap">
                  <Button size="xs" variant="outlined" onPress={() => startMode('rename')}>
                    Rename
                  </Button>
                  <Button size="xs" variant="outlined" onPress={() => startMode('move')}>
                    Move
                  </Button>
                  <Button size="xs" variant="outlined" onPress={() => startMode('delete')}>
                    Delete
                  </Button>
                </XStack>
              ) : null}
            </XStack>

            {mode !== 'none' ? (
              <form
                className={styles.panel}
                onSubmit={(e) => {
                  e.preventDefault()
                  submitFolder()
                }}
              >
                <YStack gap="2">
                  {mode === 'new' ? (
                    <>
                      <Label htmlFor={`${id}-value`} m="0">
                        New folder {selected ? `inside ${folderPath(folders, selected.id)}` : ''}
                      </Label>
                      <Input id={`${id}-value`} value={value} onChangeText={setValue} autoFocus maxLength={100} />
                    </>
                  ) : mode === 'rename' ? (
                    <>
                      <Label htmlFor={`${id}-value`} m="0">
                        Folder name
                      </Label>
                      <Input id={`${id}-value`} value={value} onChangeText={setValue} autoFocus maxLength={100} />
                    </>
                  ) : mode === 'move' ? (
                    <>
                      <label htmlFor={`${id}-value`}>
                        <SizableText fontWeight="600">Move this folder into</SizableText>
                      </label>
                      <select
                        id={`${id}-value`}
                        className={styles.select}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        autoFocus
                      >
                        <option value="">Top level</option>
                        {moveTargets.map((f) => (
                          <option key={f.id} value={f.id}>
                            {folderPath(folders, f.id)}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <Paragraph m="0">
                      Delete the folder &quot;{selected?.name}&quot;? Only empty folders can be deleted.
                    </Paragraph>
                  )}
                  {error ? (
                    <SizableText color="red-600" role="alert">
                      {error}
                    </SizableText>
                  ) : null}
                  <XStack gap="2">
                    <Button size="sm" type="submit" disabled={pending || ((mode === 'new' || mode === 'rename') && !value.trim())}>
                      {mode === 'new' ? 'Create folder' : mode === 'rename' ? 'Rename' : mode === 'move' ? 'Move' : 'Delete folder'}
                    </Button>
                    <Button size="sm" variant="quiet" onPress={() => setMode('none')}>
                      Cancel
                    </Button>
                  </XStack>
                </YStack>
              </form>
            ) : null}

            {shown.length === 0 ? (
              <Paragraph color="color-10">No clips in this folder.</Paragraph>
            ) : (
              <ul className={styles.grid} aria-label="Clips">
                {shown.map((clip, index) => (
                  <li key={clip.id}>
                    <button
                      type="button"
                      className={styles.card}
                      onClick={(e) => {
                        opener.current = e.currentTarget
                        setPlaying(index)
                      }}
                    >
                      <Image
                        src={`/api/clips/${clip.id}/thumbnail`}
                        alt=""
                        w="100%"
                        aspectRatio={16 / 9}
                        objectFit="cover"
                        rounded="sm"
                        bg="color-3"
                      />
                      <span className={styles.cardText}>
                        <SizableText fontWeight="700" className="sg-card-title">
                          {clip.name}
                        </SizableText>
                        <SizableText size="sm" color="color-10">
                          {clipLength(clip.durationSeconds)}
                        </SizableText>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </YStack>
        </div>
        </div>
      )}

      <ClipPlayer
        clips={shown}
        index={playing}
        onIndexChange={setPlaying}
        folders={folders}
        canManage={canManage}
        onClosed={() => opener.current?.focus()}
      />
    </YStack>
  )
}
