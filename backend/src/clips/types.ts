/** Video clips: the records the clip store keeps. Plan: docu/plans/202612091703-video-clips.md. */

export type ClipFolder = {
  id: string
  teamId: string
  /** `null` = a top-level folder. */
  parentId: string | null
  name: string
  createdBy: string
  createdAt: string
}

export type VideoClip = {
  id: string
  teamId: string
  folderId: string
  name: string
  durationSeconds: number
  width: number
  height: number
  /** Size of the MP4. */
  sizeBytes: number
  thumbnailBytes: number
  /** Where the clip came from: the coach's file name and the times in it (seconds). */
  sourceFileName: string
  sourceStart: number
  sourceEnd: number
  createdBy: string
  createdAt: string
}

/** A clip that was prepared but isn't published yet (see "Upload state machine"). */
export type PendingUpload = Omit<VideoClip, 'sizeBytes'> & {
  videoBytes: number
  /** Set when the thumbnail has been received and checked. */
  thumbnailReceived: boolean
  expiresAt: string
}

/** What prepare needs from the caller; the store adds the rest. */
export type PrepareRequest = Omit<PendingUpload, 'thumbnailReceived' | 'expiresAt'>

export type ClipStoreStatus = { kind: 'ready' } | { kind: 'disabled' }

export type ClipLimits = {
  maxSeconds: number
  maxBytes: number
  maxThumbnailBytes: number
  maxStorageBytes: number
}

export type ByteRange = { start: number; end: number }

/** A stored file, ready to stream (the video or the thumbnail). */
export type ClipFile = {
  size: number
  stream(range?: ByteRange): ReadableStream<Uint8Array>
}

export interface ClipStore {
  status(): ClipStoreStatus
  limits(): ClipLimits
  listFolders(teamIds: readonly string[]): Promise<ClipFolder[]>
  listClips(teamIds: readonly string[]): Promise<VideoClip[]>
  getFolder(id: string): Promise<ClipFolder | undefined>
  getClip(id: string): Promise<VideoClip | undefined>

  createFolder(folder: ClipFolder): Promise<ClipFolder>
  updateFolder(id: string, patch: { name?: string; parentId?: string | null }): Promise<ClipFolder>
  /** Refused while the folder has subfolders, clips or uploads in progress. */
  deleteFolder(id: string): Promise<void>
  updateClip(id: string, patch: { name?: string; folderId?: string }): Promise<VideoClip>
  deleteClip(id: string): Promise<void>

  /**
   * Records a pending upload and reserves its name and size. `replaces`: the id of the
   * same user's earlier pending upload for this clip (a retry), which is dropped.
   */
  prepareUpload(request: PrepareRequest, replaces?: string): Promise<PendingUpload>
  getPending(id: string): Promise<PendingUpload | undefined>
  receiveThumbnail(id: string, body: ReadableStream<Uint8Array>): Promise<void>
  /** Checks the video and publishes the clip; the pending upload is consumed. */
  receiveVideo(id: string, body: ReadableStream<Uint8Array>): Promise<VideoClip>

  openFile(id: string, kind: 'video' | 'thumbnail'): Promise<ClipFile | undefined>
  /** Removes expired uploads and files the index doesn't list. */
  cleanup(): Promise<void>
}
