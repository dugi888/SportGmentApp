/** Messages between the page and the clip-cutter worker. */
export type CutterRequest =
  | { type: 'probe'; file: File }
  | { type: 'cut'; job: string; file: File; start: number; end: number }

export type CutterResponse =
  | { type: 'probe'; ok: true; duration: number }
  | { type: 'probe'; ok: false; message: string }
  | { type: 'progress'; job: string; value: number }
  | { type: 'done'; job: string; video: ArrayBuffer; thumbnail: Blob; duration: number; width: number; height: number }
  | { type: 'error'; job: string; message: string }
