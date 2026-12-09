# Review: Video Clips

- **Reviewed:** 2026-12-09 17:06
- **Plan:** [Video Clips](../202612091703-video-clips.md)
- **Scope:** Browser cutting, team-scoped clip storage, upload routes and library playback.

## Assessment

The plan is technically plausible and keeps the full match file in the browser, which is
the central requirement. The worker, disk-backed mock store and team authorization fit the
existing architecture. Before implementation, resolve the upload trust boundary,
write/recovery semantics and spike-dependent limits; without those details, an apparently
working prototype could lose metadata or permit a stale permission to upload.

## Findings

1. **Add a live authorization check to upload (Authorization; Upload):** Excluding the
   upload route from Proxy also excludes refresh, but it must not remove authorization.
   The upload route should verify the session, call `authorize()` for `video-clips`
   create in the selected team, and verify the upload token. The token alone proves where
   the browser prepared an upload; it must not remain usable after a role or team
   revocation.

2. **Make prepared uploads one-shot and bounded (Upload; Size):** State that a prepared
   upload ID is pending, bound to one team/user/folder/name/duration/size, and consumed
   only after a successful upload. Expired, tampered, reused and mismatched requests must
   fail. Add a cleanup rule for uploads abandoned before completion.

3. **Specify exactly how bytes and the thumbnail are sent (Architecture; Upload):** Decide
   whether the body is an MP4 plus multipart JPEG metadata or two separate PUT requests.
   The server must validate the MP4 and thumbnail, enforce a server-computed maximum size,
   and publish neither file nor metadata until every required artifact is complete.

4. **Correct the atomic disk-write contract (Storage; Data):** Two files plus
   `index.json` cannot be made atomic as one operation. Specify the recovery invariant:
   index entries refer only to complete files, orphaned temporary/complete files are
   ignored or reclaimed, and a failed metadata write does not publish the clip or leave
   inaccessible fragments. Test process crashes and failed renames, not only a successful
   write.

5. **Require an in-process lock around read-modify-write operations (Storage):** The
   plan says writes use a lock, but folder and clip mutations can modify the index too.
   Make every index mutation lock the same resource, then reload/validate, mutate and
   atomically rename the index. Document behavior across multiple server processes:
   this is a correct local mock, not a shared disk implementation.

6. **Finish the team and folder authorization contract (Team; Folder):** With multiple
   teams, every create/read/move operation must verify the active team and the team of
   the source and destination folders. A clip/folder update must reject cross-team moves.
   The demo admin team should be explicit in mock data and tested through the authorization
   matrix.

7. **Close the upload size model (Output; Spike):** The spike must produce more than
   preferred bounds. Add a server `maxClipBytes` and `maxDurationSeconds`, and validate
   duration, dimensions and size from the prepared request plus the resulting MP4. The
   browser should also refuse unsupported inputs before it queues the worker.

8. **Make thumbnail extraction part of the spike (Cutting; Output):** The plan's
   Mediabunny invocation is not specified. The spike must prove first-frame JPEG
   extraction, source aspect-ratio scaling and output dimensions in supported browsers.
   Record decoder/encoder failures and whether one worker can process file transfer,
   conversion and preview correctly.

9. **Guard Worker and queue lifecycle (Queue; Leaving page):** Define retries and partial
   worker failures precisely: retry count, timeout, queue state for "saving" versus
   "saved", whether retry reuses the prepared ID or creates a new one, and which in-memory
   clips survive navigation. A tab close has no guarantee of a Worker completion or upload;
   `beforeunload` and the UI must describe that accurately.

10. **Add exact Range and playback edge cases (Watching):** The Range route should support
    single `bytes=start-end` requests and return 416 for unsatisfiable ranges. Verify
    `Accept-Ranges`, `Content-Length`, `Content-Type`, `206` and `Cache-Control:
    private`. No clip route should be prerendered or publicly cached. Test seek and a
    missing/partial file.

11. **Refine the Proxy matcher (Proxy; API):** Excluding `/api/clips/upload` must be
    explicit and must not accidentally exclude `/clips` pages or other clip routes.
    Preserve refresh and protected-prefix behavior for prepare, pages and Server Actions;
    the upload route relies on its own cookie and token checks.

12. **Add quota and cleanup behavior (Storage):** The plan has no maximum disk usage.
    Before implementation, define the mock-store response when disk is full or unwritable,
    temporary-file cleanup, orphan cleanup and when storage-freeing is allowed. `none`
    mode should disable only disk-backed operations and return a typed, user-visible
    configuration state.

## Recommended plan changes

- Extend step 0 from browser measurements to one deliverable spike document with
  Mediabunny API calls, supported input matrix, output dimensions, file size/duration
  measurements and thumbnail extraction.
- Fill in the open questions before implementation: set the maximum duration and size,
  confirm audio retention, confirm team matrix ownership and names, and decide whether
  admin belongs to `sgfc`.
- Add a "prepare/consume/upload" state machine to the backend types and tests.
- Make thumbnail and MP4 validation, not filename or browser MIME type, authoritative.
- Add `/clips/cut` to protected paths and permission menus.

## Verification gaps

The verification list should add:

- Stale role/team revoke after prepare before upload: 403 and no stored file.
- Prepared upload reuse, wrong clip ID, wrong team/user and wrong folder: refused.
- Aborted/corrupt upload and thumbnail failure leave no clip and no orphan metadata.
- Concurrent prepare/save, concurrent folder renames and delete-in-progress behavior.
- Disk full and unwritable `CLIP_STORAGE_DIR` startup/runtime failures.
- Two server processes do not report a successful write unless the index is published
  consistently (with the limitation that sharing a disk is local-only).
- Mobile and unsupported-browser fallback with no encoder; keyboard controls and dialog
  focus remain accessible.

## Documentation checked

- Bundled Next.js Proxy guide:
  [`proxy.md`](../../../apps/web/node_modules/next/dist/docs/app/getting-started/proxy.md).
- Bundled Next.js Proxy file convention:
  [`proxy.md`](../../../apps/web/node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md).
- Bundled Next.js Route Handler guide:
  [`route-handlers.md`](../../../apps/web/node_modules/next/dist/docs/app/getting-started/route-handlers.md).
