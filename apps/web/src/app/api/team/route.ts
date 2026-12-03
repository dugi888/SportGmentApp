import { getTeam } from '@sportgment/backend'

export async function GET() {
  return Response.json(await getTeam())
}
