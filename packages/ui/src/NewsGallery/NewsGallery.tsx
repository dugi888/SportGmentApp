import { useRef, useState } from 'react'
import {
  Button,
  Dialog,
  Image,
  SizableText,
  type TamaguiElement,
  XStack,
  YStack,
} from 'tamagui'

export type GalleryImage = {
  src: string
  /** Describes the photo for screen readers. */
  alt: string
  /** Visible text under the photo in the lightbox. */
  caption?: string
}

export type NewsGalleryProps = {
  images: GalleryImage[]
  /** Used in the lightbox title, e.g. "{title}: photo 2 of 6". */
  title: string
}

/**
 * Thumbnail grid that opens a lightbox (Tamagui Dialog: portal, focus trap,
 * Escape). ←/→ switch photos; on close, focus returns to the thumbnail that
 * opened it. Platform-neutral: no web-only APIs.
 */
export function NewsGallery({ images, title }: NewsGalleryProps) {
  const [index, setIndex] = useState<number | null>(null)
  const thumbRefs = useRef<(TamaguiElement | null)[]>([])
  /** Thumbnail to focus after closing (the one that opened the lightbox). */
  const openerIndex = useRef(0)

  if (images.length === 0) return null

  const total = images.length
  const current = index === null ? null : images[index]
  const canPrev = index !== null && index > 0
  const canNext = index !== null && index < total - 1
  const prev = () => canPrev && setIndex(index - 1)
  const next = () => canNext && setIndex(index + 1)

  return (
    <>
      <XStack flexWrap="wrap" m="-1">
        {images.map((image, i) => (
          <YStack key={image.src} w="33.333% max-sm:50%" p="1">
            <YStack
              ref={(el: TamaguiElement | null) => {
                thumbRefs.current[i] = el
              }}
              render="button"
              aria-label={`Open photo ${i + 1} of ${total}: ${image.alt}`}
              aria-haspopup="dialog"
              onPress={() => {
                openerIndex.current = i
                setIndex(i)
              }}
              p="0"
              borderWidth={0}
              rounded="md"
              overflow="hidden"
              cursor="pointer"
              bg="color-3"
              opacity="1 hover:0.85"
            >
              <Image src={image.src} alt="" objectFit="cover" w="100%" aspectRatio={4 / 3} />
            </YStack>
          </YStack>
        ))}
      </XStack>

      <Dialog
        modal
        open={current !== null}
        onOpenChange={(open) => {
          if (!open) setIndex(null)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay key="overlay" bg="shadow-7" />
          <Dialog.Content
            key="content"
            w="92%"
            maxW={820}
            maxH="95vh"
            overflowY="auto"
            overflowX="hidden"
            p="4"
            gap="3"
            onCloseAutoFocus={(details) => {
              // Replace the default (focus the Dialog trigger, which we don't use).
              details.cancel()
              const opener = thumbRefs.current[openerIndex.current] as { focus?: () => void } | null
              opener?.focus?.()
            }}
            onKeyDown={(event: { key: string; preventDefault: () => void }) => {
              if (event.key === 'ArrowLeft') {
                event.preventDefault()
                prev()
              } else if (event.key === 'ArrowRight') {
                event.preventDefault()
                next()
              }
            }}
          >
            {current && index !== null ? (
              <>
                <XStack justify="space-between" items="center" gap="3">
                  <Dialog.Title fontSize="lg" fontWeight="600" m="0">
                    {title}: photo {index + 1} of {total}
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <Button size="sm" variant="quiet" aria-label="Close gallery">
                      ✕
                    </Button>
                  </Dialog.Close>
                </XStack>

                <Image
                  src={current.src}
                  alt={current.alt}
                  objectFit="contain"
                  w="100%"
                  aspectRatio={4 / 3}
                  rounded="md"
                  bg="color-2"
                />

                <Dialog.Description color="color-11" minH={24}>
                  {current.caption ?? ''}
                </Dialog.Description>

                <XStack justify="space-between" items="center" gap="3">
                  <Button size="sm" variant="outlined" disabled={!canPrev} onPress={prev}>
                    ← Previous
                  </Button>
                  <SizableText color="color-10" aria-live="polite">
                    {index + 1} / {total}
                  </SizableText>
                  <Button size="sm" variant="outlined" disabled={!canNext} onPress={next}>
                    Next →
                  </Button>
                </XStack>
              </>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>
    </>
  )
}
