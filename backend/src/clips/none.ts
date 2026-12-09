import { ClipStorageDisabledError } from './errors'
import type { ClipLimits, ClipStore } from './types'

/**
 * CLIP_STORAGE=none: no clip storage on this deployment (e.g. Vercel, whose file system
 * is read-only). Reads are empty; every change is refused with a typed error.
 */
export function noneClipStore(limits: ClipLimits): ClipStore {
  const refuse = async (): Promise<never> => {
    throw new ClipStorageDisabledError()
  }
  return {
    status: () => ({ kind: 'disabled' }),
    limits: () => limits,
    listFolders: async () => [],
    listClips: async () => [],
    getFolder: async () => undefined,
    getClip: async () => undefined,
    getPending: async () => undefined,
    openFile: async () => undefined,
    cleanup: async () => undefined,
    createFolder: refuse,
    updateFolder: refuse,
    deleteFolder: refuse,
    updateClip: refuse,
    deleteClip: refuse,
    prepareUpload: refuse,
    receiveThumbnail: refuse,
    receiveVideo: refuse,
  }
}
