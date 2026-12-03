import { getTrainings } from '@sportgment/backend'

export async function GET() {
  return Response.json(await getTrainings())
}
