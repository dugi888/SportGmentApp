import { loadNews } from '@/lib/news'

export async function GET() {
  return Response.json(await loadNews())
}
