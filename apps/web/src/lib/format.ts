import type { NewsItem } from '@sportgment/backend'

export const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})

const categoryLabel: Record<NewsItem['category'], string> = {
  article: 'Article',
  interview: 'Interview',
  'match-report': 'Match report',
}

/** "Interview · 2 Dec 2026, 15:30" */
export function newsMeta(item: NewsItem): string {
  return `${categoryLabel[item.category]} · ${dateTimeFormat.format(new Date(item.publishedAt))}`
}
