import type { Metadata } from 'next'
import { NewsFeedView } from '@/components/NewsFeedView'
import { loadNews } from '@/lib/news'

export const metadata: Metadata = {
  title: 'News',
  description: 'Club news, interviews and match reports.',
}

export default async function NewsPage() {
  const news = await loadNews()
  return <NewsFeedView news={news} />
}
