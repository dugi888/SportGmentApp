import { getNews, getNewsItem } from '@sportgment/backend'
import { cacheLife } from 'next/cache'

/**
 * Cached news loaders shared by pages and route handlers.
 * `'use cache'` must live in a helper like these: it is not allowed directly
 * in a Route Handler body.
 */
export async function loadNews() {
  'use cache'
  cacheLife('hours')
  return getNews()
}

export async function loadNewsItem(id: string) {
  'use cache'
  cacheLife('hours')
  return getNewsItem(id)
}
