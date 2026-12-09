import { randomUUID } from 'node:crypto'
import { clipUploadSecret, signUploadToken } from '@sportgment/backend/clips'
import { authorize, authorizeAccess } from '@/lib/auth'
import { activeTeam, clipErrorResponse, clipStore, noStore } from '@/lib/clips'

/**
 * Step 1 of a clip upload (plan: "Upload state machine"). Goes through proxy.ts, so the
 * session is refreshed here. Checks the permission, the folder, the name, the limits and
 * the quota, records a pending upload and returns its id and upload token. The bytes
 * follow with two PUTs to /api/clips/upload/{id}/thumbnail and /video.
 */
export async function POST(request: Request) {
  const access = await authorizeAccess('create', 'video-clips')
  if (access instanceof Response) return access

  let input: Record<string, unknown>
  try {
    input = await request.json()
  } catch {
    return Response.json({ error: 'Expected JSON' }, { status: 400, headers: noStore })
  }
  if (!access) return Response.json({ error: 'Sign in required' }, { status: 401, headers: noStore })
  const teamId = activeTeam(access, input.teamId)
  if (!teamId) return Response.json({ error: 'Choose one of your teams' }, { status: 422, headers: noStore })

  const num = (key: string) => (typeof input[key] === 'number' ? (input[key] as number) : Number.NaN)
  const str = (key: string, max: number) =>
    typeof input[key] === 'string' ? (input[key] as string).trim().slice(0, max) : ''
  const candidate = {
    id: randomUUID(),
    teamId,
    folderId: str('folderId', 100),
    name: str('name', 200),
    durationSeconds: num('durationSeconds'),
    width: num('width'),
    height: num('height'),
    sizeBytes: num('videoBytes'),
    thumbnailBytes: num('thumbnailBytes'),
    sourceFileName: str('sourceFileName', 255) || 'video',
    sourceStart: num('sourceStart'),
    sourceEnd: num('sourceEnd'),
    createdBy: access.id,
    createdAt: new Date().toISOString(),
  }

  const user = await authorize('video-clips', { action: 'create', candidate })
  if (user instanceof Response) return user

  try {
    const store = await clipStore()
    const { sizeBytes, ...rest } = candidate
    const replaces = typeof input.replaces === 'string' ? input.replaces : undefined
    const pending = await store.prepareUpload({ ...rest, videoBytes: sizeBytes }, replaces)
    const token = signUploadToken(
      {
        id: pending.id,
        userId: pending.createdBy,
        teamId: pending.teamId,
        folderId: pending.folderId,
        videoBytes: pending.videoBytes,
        thumbnailBytes: pending.thumbnailBytes,
        exp: Date.parse(pending.expiresAt),
      },
      clipUploadSecret(),
    )
    return Response.json({ id: pending.id, token, expiresAt: pending.expiresAt }, { status: 201, headers: noStore })
  } catch (error) {
    return clipErrorResponse(error)
  }
}
