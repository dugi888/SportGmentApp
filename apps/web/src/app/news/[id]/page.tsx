import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { NewsPostSkeleton } from '@/components/NewsPostSkeleton'
import { NewsPostView } from '@/components/NewsPostView'
import { loadNews, loadNewsItem } from '@/lib/news'

/** Prerender every post. Cache Components requires at least one param. */
export async function generateStaticParams() {
  const news = await loadNews()
  return news.map((item) => ({ id: item.id }))
}

export async function generateMetadata({ params }: PageProps<'/news/[id]'>): Promise<Metadata> {
  const { id } = await params
  const item = await loadNewsItem(id)
  return item ? { title: item.title, description: item.summary } : { title: 'Post not found' }
}

/**
 * `params` is URL data: it is read inside <Suspense> so the page's App Shell
 * stays shared by every post link and client navigations are instant
 * (see next/dist/docs/messages/instant-shell-url-data.md).
 */
export default function NewsPostPage({ params }: PageProps<'/news/[id]'>) {
  return (
    <Suspense fallback={<NewsPostSkeleton />}>
      <NewsPost params={params} />
    </Suspense>
  )
}

async function NewsPost({ params }: { params: PageProps<'/news/[id]'>['params'] }) {
  const { id } = await params
  const item = await loadNewsItem(id)
  if (!item) notFound()
  return <NewsPostView item={item} />
}
