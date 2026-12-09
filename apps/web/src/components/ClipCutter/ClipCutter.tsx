'use client'

import type { ClipFolder } from '@sportgment/backend/clips'
import { Button, H1, Input, Label, Paragraph, PrimaryButton, SizableText, XStack, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from 'react'
import { ClipQueue } from '@/components/ClipQueue'
import { FolderPicker } from '@/components/FolderPicker'
import { clipLength, clipTime, folderPath } from '@/lib/clip-format'
import { enqueue, getServerSnapshot, getSnapshot, hasUnsaved, probeFile, subscribe } from '@/lib/clip-queue'
import styles from './ClipCutter.module.css'

type ClipCutterProps = {
  teamIds: string[]
  folders: ClipFolder[]
  /** Existing clip names per folder, to warn about a taken name before saving. */
  clipNames: { folderId: string; name: string }[]
  maxSeconds: number
}

type Source =
  | { status: 'none' }
  | { status: 'checking'; file: File }
  | { status: 'error'; file: File; message: string }
  | { status: 'ready'; file: File; url: string }

/** Focus in a field or on a control: Space belongs to it, not to the markers. */
function ownsSpace(target: EventTarget | null) {
  return target instanceof Element && !!target.closest('input:not([type=range]), textarea, select, button, a, [contenteditable="true"]')
}

const noSubscribe = () => () => {}
/** Can this browser encode video (WebCodecs) in a worker? `null` while rendering on the server. */
const canCut = () => typeof VideoEncoder !== 'undefined' && typeof Worker !== 'undefined'

const sameName = (a: string, b: string) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'accent' }) === 0

/**
 * The cutting page: open a match video from this computer, mark actions with Space, save
 * each as a clip. The video never leaves the browser; only the clips are uploaded, in
 * the background (lib/clip-queue.ts).
 */
export function ClipCutter({ teamIds, folders: initialFolders, clipNames, maxSeconds }: ClipCutterProps) {
  const id = useId()
  const supported = useSyncExternalStore(noSubscribe, canCut, () => null)
  const [source, setSource] = useState<Source>({ status: 'none' })
  const [folders, setFolders] = useState(initialFolders)
  const [teamId, setTeamId] = useState(teamIds[0] ?? '')
  const [folderId, setFolderId] = useState<string | null>(null)
  const [start, setStart] = useState<number | null>(null)
  const [end, setEnd] = useState<number | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [formError, setFormError] = useState('')
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [dragging, setDragging] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const previewUntil = useRef<number | null>(null)
  const queue = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  // Closing or reloading the tab loses clips that aren't saved: ask first.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsaved()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  // The object URL lives as long as this file is open.
  useEffect(() => {
    if (source.status !== 'ready') return
    return () => URL.revokeObjectURL(source.url)
  }, [source])

  const ready = source.status === 'ready'
  const length = start !== null && end !== null ? end - start : null
  const tooLong = length !== null && length > maxSeconds
  const runningLength = start !== null && end === null ? time - start : null

  const openFile = async (file: File | undefined) => {
    if (!file) return
    resetMarkers()
    setSource({ status: 'checking', file })
    const probe = await probeFile(file)
    if (!probe.ok) return setSource({ status: 'error', file, message: probe.message })
    setSource({ status: 'ready', file, url: URL.createObjectURL(file) })
    setAnnouncement(`${file.name} is open. Press Space at the start of an action.`)
  }

  function resetMarkers() {
    setStart(null)
    setEnd(null)
    setFormOpen(false)
    setFormError('')
    setName('')
  }

  const video = () => videoRef.current

  function togglePlay() {
    const v = videoRef.current
    if (!v) return
    previewUntil.current = null
    if (v.paused) void v.play()
    else v.pause()
  }

  function markStart() {
    const v = videoRef.current
    if (!v) return
    setStart(v.currentTime)
    setEnd(null)
    setAnnouncement(`Start marker at ${clipTime(v.currentTime)}`)
  }

  function markEnd() {
    const v = videoRef.current
    if (!v || start === null) return
    if (v.currentTime <= start + 0.2) {
      setAnnouncement('The end must be after the start marker.')
      return
    }
    v.pause()
    setEnd(v.currentTime)
    setFormOpen(true)
    setFormError('')
    setAnnouncement(`End marker at ${clipTime(v.currentTime)}. Name the clip and choose a folder.`)
  }

  function closeForm(message: string) {
    resetMarkers()
    setAnnouncement(message)
    // Back to the player, ready for the next action.
    requestAnimationFrame(() => playerRef.current?.focus())
  }

  // Space / Escape / arrows: one listener for the page, reading the latest state.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
      const v = videoRef.current
      if (!v) return
      if (event.key === 'Escape') {
        if (formOpen) {
          event.preventDefault()
          closeForm('Clip discarded.')
        } else if (start !== null) {
          setStart(null)
          setAnnouncement('Start marker removed.')
        }
        return
      }
      if (formOpen || ownsSpace(event.target)) return
      if (event.key === ' ') {
        event.preventDefault()
        if (start === null) markStart()
        else markEnd()
      } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault()
        const step = (event.shiftKey ? 1 : 5) * (event.key === 'ArrowLeft' ? -1 : 1)
        v.currentTime = Math.min(Math.max(0, v.currentTime + step), v.duration || 0)
      }
  })

  useEffect(() => {
    if (!ready) return
    const listener = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [ready])

  useEffect(() => {
    if (formOpen) nameRef.current?.focus()
  }, [formOpen])

  const nudge = (which: 'start' | 'end', delta: number) => {
    const max = duration || Number.POSITIVE_INFINITY
    if (which === 'start' && start !== null) {
      const next = Math.min(Math.max(0, start + delta), (end ?? max) - 0.2)
      setStart(next)
      if (video()) video()!.currentTime = next
    } else if (which === 'end' && end !== null && start !== null) {
      const next = Math.max(Math.min(max, end + delta), start + 0.2)
      setEnd(next)
      if (video()) video()!.currentTime = next
    }
  }

  const preview = () => {
    const v = video()
    if (!v || start === null || end === null) return
    v.currentTime = start
    previewUntil.current = end
    void v.play()
  }

  const nameTaken =
    !!folderId &&
    (clipNames.some((c) => c.folderId === folderId && sameName(c.name, name)) ||
      queue.some((q) => q.folderId === folderId && q.state !== 'failed' && sameName(q.name, name)))

  const save = () => {
    if (source.status !== 'ready' || start === null || end === null) return
    if (!name.trim()) return setFormError('Give the clip a name.')
    if (!folderId) return setFormError('Choose a folder, or create one.')
    if (tooLong) return setFormError(`A clip can be at most ${maxSeconds} seconds. Move a marker.`)
    if (nameTaken) return setFormError('A clip with this name is already in this folder.')
    enqueue({ name: name.trim(), folderId, teamId, file: source.file, start, end })
    const v = video()
    if (v) v.currentTime = end
    closeForm(`Saving "${name.trim()}" in the background. Press Space at the start of the next action.`)
  }

  // --- rendering -------------------------------------------------------------------

  const pct = (t: number) => `${duration ? Math.min(100, (t / duration) * 100) : 0}%`

  return (
    <YStack gap="5">
      <YStack gap="2" maxW={760}>
        <Link href="/clips" className="sg-text-link">
          <SizableText color="color-10">Video clips</SizableText>
        </Link>
        <H1 fontSize="6xl max-sm:5xl" lineHeight="6xl max-sm:5xl" fontWeight="800" m="0">
          Cut clips
        </H1>
        <Paragraph color="color-10">
          Open a match video from this computer and press <kbd className={styles.kbd}>Space</kbd> at the start of an
          action and again at its end. Only the clips are uploaded; the match video stays on your computer. Clips are
          saved without sound, up to {maxSeconds} seconds each.
        </Paragraph>
        <Paragraph color="color-10" className={styles.touchNote}>
          Cutting is made for a computer with a keyboard. On this device, you can watch clips in the library.
        </Paragraph>
      </YStack>

      {supported === false ? (
        <YStack p="4" bg="color-2" rounded="sm" role="alert">
          <Paragraph m="0">
            This browser can&apos;t cut video. Use a current version of Chrome or Edge on a computer.
          </Paragraph>
        </YStack>
      ) : null}

      {supported && teamIds.length > 1 ? (
        <XStack gap="3" items="center">
          <label htmlFor={`${id}-team`}>
            <SizableText>Team</SizableText>
          </label>
          <select
            id={`${id}-team`}
            className={styles.select}
            value={teamId}
            onChange={(e) => {
              setTeamId(e.target.value)
              setFolderId(null)
            }}
          >
            {teamIds.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </XStack>
      ) : null}

      {supported ? (
        <label
          className={styles.drop}
          data-dragging={dragging || undefined}
          data-compact={ready || undefined}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void openFile(e.dataTransfer.files[0])
          }}
        >
          <input
            type="file"
            accept="video/*,.mp4,.mov,.mkv,.webm"
            className={styles.fileInput}
            onChange={(e) => void openFile(e.target.files?.[0])}
          />
          <SizableText fontWeight="700">
            {source.status === 'none' ? 'Choose a match video' : 'Choose another video'}
          </SizableText>
          <SizableText color="color-10" size="sm">
            {source.status === 'none'
              ? 'or drop it here. MP4 from a camera or a broadcast works best.'
              : source.status === 'checking'
                ? `Checking ${source.file.name}…`
                : source.file.name}
          </SizableText>
        </label>
      ) : null}

      {source.status === 'error' ? (
        <YStack p="4" bg="color-2" rounded="sm" role="alert">
          <Paragraph m="0">
            {source.file.name}: {source.message}
          </Paragraph>
        </YStack>
      ) : null}

      {source.status === 'ready' ? (
        <div className={styles.area}>
        <div className={styles.workspace} data-form={formOpen || undefined}>
          <YStack gap="3" minW={0}>
            <div
              ref={playerRef}
              tabIndex={-1}
              className={styles.player}
              aria-label="Match video. Space sets the start and end of a clip."
            >
              <video
                ref={videoRef}
                src={source.url}
                className={styles.video}
                playsInline
                onClick={togglePlay}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime
                  setTime(t)
                  if (previewUntil.current !== null && t >= previewUntil.current) {
                    e.currentTarget.pause()
                    previewUntil.current = null
                  }
                }}
              />
            </div>

            <div className={styles.timeline}>
              {start !== null ? (
                <span
                  className={styles.selection}
                  style={{ left: pct(start), width: `calc(${pct(end ?? time)} - ${pct(start)})` }}
                />
              ) : null}
              {start !== null ? <span className={styles.marker} style={{ left: pct(start) }} title="Start" /> : null}
              {end !== null ? <span className={styles.marker} style={{ left: pct(end) }} title="End" /> : null}
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.04}
                value={time}
                aria-label="Position in the video"
                aria-valuetext={clipTime(time)}
                onChange={(e) => {
                  const v = video()
                  if (v) v.currentTime = Number(e.target.value)
                }}
              />
            </div>

            <XStack gap="3" items="center" flexWrap="wrap">
              <Button size="sm" variant="outlined" onPress={togglePlay} aria-label={playing ? 'Pause' : 'Play'} minW={88}>
                {playing ? 'Pause' : 'Play'}
              </Button>
              {start === null ? (
                <Button size="sm" variant="outlined" onPress={markStart} disabled={formOpen}>
                  Set start
                </Button>
              ) : (
                <Button size="sm" variant="outlined" onPress={markEnd} disabled={formOpen}>
                  Set end
                </Button>
              )}
              <SizableText fontFamily="heading" fontSize="lg" className={styles.tabular}>
                {clipTime(time)} / {clipTime(duration, true)}
              </SizableText>
              {runningLength !== null ? (
                <SizableText color={runningLength > maxSeconds ? 'red-600' : 'color-10'} className={styles.tabular}>
                  Clip from {clipTime(start!)}: {clipLength(Math.max(0, runningLength))}
                  {runningLength > maxSeconds ? `, longer than ${maxSeconds} s` : ''}
                </SizableText>
              ) : null}
            </XStack>
            <SizableText color="color-10" size="sm">
              Space: set start, then end. Click the video: play or pause. ← →: 5 s back or forward (with Shift: 1 s).
              Esc: remove the start marker.
            </SizableText>
          </YStack>

          {formOpen && start !== null && end !== null ? (
            <form
              className={styles.form}
              aria-label="Save clip"
              onSubmit={(e) => {
                e.preventDefault()
                save()
              }}
            >
              <YStack gap="4">
                <SizableText fontFamily="heading" fontSize="2xl" fontWeight="700">
                  Save clip
                </SizableText>
                <YStack gap="1">
                  <Label htmlFor={`${id}-name`} m="0">
                    Name
                  </Label>
                  <Input
                    id={`${id}-name`}
                    ref={nameRef as never}
                    value={name}
                    onChangeText={(value: string) => {
                      setName(value)
                      setFormError('')
                    }}
                    maxLength={100}
                    placeholder={`e.g. Counterattack, ${clipTime(start, true)}`}
                  />
                </YStack>

                <YStack gap="1">
                  <SizableText fontWeight="600" id={`${id}-folder-label`}>
                    Folder{folderId ? `: ${folderPath(folders, folderId)}` : ''}
                  </SizableText>
                  <FolderPicker
                    folders={folders.filter((f) => f.teamId === teamId)}
                    selectedId={folderId}
                    onSelect={setFolderId}
                    onCreated={(folder) => setFolders((list) => [...list, folder])}
                    teamId={teamId}
                  />
                </YStack>

                <YStack gap="2">
                  <MarkerRow label="Start" value={start} onNudge={(d) => nudge('start', d)} />
                  <MarkerRow label="End" value={end} onNudge={(d) => nudge('end', d)} />
                  <SizableText color={tooLong ? 'red-600' : 'color-10'} className={styles.tabular}>
                    Length {clipLength(length ?? 0)}
                    {tooLong ? `: at most ${maxSeconds} s` : ''}
                  </SizableText>
                  <XStack>
                    <Button size="sm" variant="outlined" onPress={preview}>
                      Preview
                    </Button>
                  </XStack>
                </YStack>

                {formError || nameTaken ? (
                  <SizableText color="red-600" role="alert">
                    {formError || 'A clip with this name is already in this folder.'}
                  </SizableText>
                ) : null}

                <XStack gap="3" flexWrap="wrap">
                  <PrimaryButton type="submit">Save clip</PrimaryButton>
                  <Button variant="outlined" onPress={() => closeForm('Clip discarded.')}>
                    Discard
                  </Button>
                </XStack>
              </YStack>
            </form>
          ) : null}
        </div>
        </div>
      ) : null}

      <div aria-live="polite" className={styles.srOnly}>
        {announcement}
      </div>

      <ClipQueue />
    </YStack>
  )
}

function MarkerRow({ label, value, onNudge }: { label: string; value: number; onNudge: (delta: number) => void }) {
  return (
    <XStack gap="2" items="center">
      <SizableText w={48}>{label}</SizableText>
      <Button size="xs" variant="outlined" onPress={() => onNudge(-1)} aria-label={`${label} 1 second earlier`}>
        −1 s
      </Button>
      <SizableText fontFamily="heading" fontSize="lg" minW={72} text="center" className={styles.tabular}>
        {clipTime(value)}
      </SizableText>
      <Button size="xs" variant="outlined" onPress={() => onNudge(1)} aria-label={`${label} 1 second later`}>
        +1 s
      </Button>
    </XStack>
  )
}
