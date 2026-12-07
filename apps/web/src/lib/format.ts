import type { NewsItem } from '@sportgment/backend'

export const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})

/** "2 Dec 2026" */
export const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })

/** "15:30" */
export const timeFormat = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'UTC' })

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })

/** Parts for a fixture-list date block: { day: "8", month: "Dec", weekday: "Tue" }. */
export function dateBlock(iso: string) {
  const date = new Date(iso)
  return { day: dayFormat.format(date), month: monthFormat.format(date), weekday: weekdayFormat.format(date) }
}

export const categoryLabel: Record<NewsItem['category'], string> = {
  article: 'Article',
  interview: 'Interview',
  'match-report': 'Match report',
}

/** Props shared by every NewsCard: category tag and publication date. */
export function newsCardMeta(item: NewsItem) {
  return { category: categoryLabel[item.category], date: dateFormat.format(new Date(item.publishedAt)) }
}
