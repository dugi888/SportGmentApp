'use client'

import { SizableText } from '@sportgment/ui'
import Link from 'next/link'

export function BackToNewsLink() {
  return (
    <Link href="/news" className="sg-text-link" style={{ alignSelf: 'flex-start' }}>
      <SizableText fontWeight="600">All news</SizableText>
    </Link>
  )
}
