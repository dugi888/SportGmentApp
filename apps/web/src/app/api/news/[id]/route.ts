import { loadNews, loadNewsItem } from '@/lib/news'

export async function generateStaticParams() {
  const news = await loadNews()
  return news.map((item) => ({ id: item.id }))
}

export async function GET(_request: Request, { params }: RouteContext<'/api/news/[id]'>) {
  const { id } = await params
  const item = await loadNewsItem(id)
  if (!item) {
    return Response.json({ error: 'Not found' }, { status: 404 })
  }
  return Response.json(item)
}
