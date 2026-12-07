'use client'

import { SizableText } from '@sportgment/ui'
import Link from 'next/link'

export function BackToNewsLink() {
  return (
    <Link href="/news" className="sg-link" style={{ alignSelf: 'flex-start' }}>
      <SizableText color="color-10 hover:color">← Back to news</SizableText>
    </Link>
  )
}
