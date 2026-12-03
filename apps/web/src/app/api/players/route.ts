import { getPlayers } from '@sportgment/backend'

export async function GET() {
  return Response.json(await getPlayers())
}
