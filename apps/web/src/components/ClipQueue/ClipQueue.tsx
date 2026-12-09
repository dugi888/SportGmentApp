'use client'

import { Button, SizableText, XStack, YStack } from '@sportgment/ui'
import { useSyncExternalStore } from 'react'
import { type QueueItem, clearSaved, discard, getServerSnapshot, getSnapshot, retry, subscribe } from '@/lib/clip-queue'
import styles from './ClipQueue.module.css'

const STATE_LABEL: Record<QueueItem['state'], string> = {
  waiting: 'Waiting',
  cutting: 'Cutting',
  preparing: 'Preparing upload',
  uploading: 'Uploading',
  saved: 'Saved',
  failed: 'Failed',
}

function status(item: QueueItem) {
  if (item.state === 'failed') return `${item.failedAt === 'cutting' ? 'Cutting' : 'Upload'} failed: ${item.error ?? ''}`
  if (item.state === 'cutting' || item.state === 'uploading') {
    return `${STATE_LABEL[item.state]} ${Math.round(item.progress * 100)} %`
  }
  return STATE_LABEL[item.state]
}

/** The clips being cut and uploaded in the background, with Retry for failed ones. */
export function ClipQueue() {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  if (items.length === 0) return null
  const unsaved = items.filter((item) => item.state !== 'saved').length

  return (
    <YStack gap="3" render="section" aria-labelledby="clip-queue-title">
      <XStack justify="space-between" items="baseline" gap="3" flexWrap="wrap">
        <SizableText id="clip-queue-title" render="h2" fontFamily="heading" fontSize="2xl" fontWeight="700" m="0">
          Saving clips
        </SizableText>
        {items.some((item) => item.state === 'saved') ? (
          <Button size="xs" variant="quiet" onPress={clearSaved}>
            Clear saved
          </Button>
        ) : null}
      </XStack>
      {unsaved > 0 ? (
        <SizableText color="color-10" size="sm">
          Clips that aren&apos;t saved yet are lost if you close or reload this tab. You can open other pages of the app
          meanwhile.
        </SizableText>
      ) : null}
      <ol className={styles.list}>
        {items.map((item) => (
          <li key={item.key} className={styles.item} data-state={item.state}>
            <XStack justify="space-between" items="center" gap="3" flexWrap="wrap">
              <YStack gap="1" minW={0} shrink={1}>
                <SizableText fontWeight="600">{item.name}</SizableText>
                <SizableText size="sm" color={item.state === 'failed' ? 'red-600' : 'color-10'} aria-live="polite">
                  {status(item)}
                </SizableText>
              </YStack>
              {item.state === 'failed' ? (
                <XStack gap="2">
                  <Button size="xs" variant="outlined" onPress={() => retry(item.key)}>
                    Retry
                  </Button>
                  <Button size="xs" variant="quiet" onPress={() => discard(item.key)}>
                    Discard
                  </Button>
                </XStack>
              ) : null}
            </XStack>
            {item.state === 'cutting' || item.state === 'uploading' ? (
              <progress className={styles.progress} value={item.progress} max={1} aria-label={`${item.name}: ${status(item)}`} />
            ) : null}
          </li>
        ))}
      </ol>
    </YStack>
  )
}
