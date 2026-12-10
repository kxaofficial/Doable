/**
 * Thumbnail capture scheduling — debounced so only one capture runs
 * at a time per project, with a TTL so a hung capture can't
 * permanently block.
 */

import { sql } from "../db/index.js";
import {
  getDevServerInternalUrl,
  getDevServerInternalUrlWhenReady,
  startDevServer,
  stopDevServer,
} from "../projects/dev-server.js";
import { startingServers } from "../projects/dev-server-core.js";
import { broadcastToRoom } from "./yjs-bridge.js";

// Map of projectId → timestamp when capture started.
const captureInProgress = new Map<string, number>();
const CAPTURE_TTL_MS = 60_000; // 60 seconds

/**
 * Schedule a thumbnail capture for a project. Debounced — only one
 * capture runs at a time per project. Waits for Vite HMR to settle
 * before taking the screenshot.
 *
 * @param projectId - The project to capture
 * @param delayMs - How long to wait for Vite HMR to settle (default: 3000)
 */
export function scheduleThumbnailCapture(projectId: string, delayMs = 3000): void {
  const existingTs = captureInProgress.get(projectId);
  if (existingTs) {
    if (Date.now() - existingTs < CAPTURE_TTL_MS) {
      console.log(`[Thumbnail] Skipping capture for ${projectId} — already in progress`);
      return;
    }
    console.warn(`[Thumbnail] Previous capture for ${projectId} expired (>60s) — allowing retry`);
  }
  captureInProgress.set(projectId, Date.now());

  const internalUrl = getDevServerInternalUrl(projectId);
  if (!internalUrl) {
    captureInProgress.delete(projectId);
    console.warn(`[Thumbnail] Skipping capture for ${projectId} — dev server not running`);
    return;
  }

  const previewUrl = `${internalUrl}/preview/${projectId}/`;
  setTimeout(() => {
    captureAndPersistThumbnail(projectId, previewUrl)
      .catch((err) => console.warn(`[Thumbnail] Capture failed for ${projectId}:`, err))
      .finally(() => captureInProgress.delete(projectId));
  }, delayMs);
}

type CaptureOptions = {
  retries?: number;
  retryDelayMs?: number;
  triggeredBy?: "auto" | "admin" | "regenerate";
};

/**
 * Capture a project's thumbnail from an already-known preview URL and,
 * on success, persist `thumbnail_url` and notify the project room.
 * Never throws — returns false when the capture itself fails. A failed
 * DB save only warns (the PNG exists; the next capture re-saves the URL).
 */
async function captureAndPersistThumbnail(
  projectId: string,
  previewUrl: string,
  opts?: CaptureOptions,
): Promise<boolean> {
  let filePath: string | null;
  try {
    const { captureProjectThumbnail } = await import("../thumbnails/capture.js");
    filePath = await captureProjectThumbnail(projectId, previewUrl, opts);
  } catch (err) {
    console.warn(`[Thumbnail] Capture failed for ${projectId}:`, err);
    return false;
  }

  if (!filePath) {
    console.warn(`[Thumbnail] Capture returned null for ${projectId} — preview may have errors`);
    return false;
  }

  try {
    const thumbnailUrl = `/thumbnails/${projectId}.png`;
    await sql`UPDATE projects SET thumbnail_url = ${thumbnailUrl}, updated_at = NOW() WHERE id = ${projectId}`;
    broadcastToRoom(projectId, {
      type: "thumbnail:updated",
      thumbnailUrl,
    }).catch(() => {});
  } catch (e) {
    console.warn("[Thumbnail] Failed to save URL to DB:", e);
  }
  return true;
}

/**
 * Capture a project's thumbnail even when its dev server is stopped —
 * the case for every idle project, which the running-only paths
 * (`scheduleThumbnailCapture`, the old backfill gate) could never heal.
 *
 * If the server isn't running, start it (unless a start is already in
 * flight — e.g. the editor is opening the project — in which case just
 * await that start), capture, and stop the server again ONLY if this
 * call started it. A server that was already running, or whose start
 * was already in flight, is left exactly as found.
 *
 * Never throws: a failed start or capture warns and returns false,
 * leaving `thumbnail_url` NULL so the next backfill sweep retries.
 */
export async function captureThumbnailEnsuringServer(
  projectId: string,
  opts?: CaptureOptions,
): Promise<boolean> {
  let internalUrl = getDevServerInternalUrl(projectId);
  let startedByUs = false;

  if (!internalUrl) {
    // Claim ownership only if no start was already in flight, so we
    // never stop a server another caller (e.g. the editor) just started.
    const startAlreadyInFlight = startingServers.has(projectId);
    try {
      await startDevServer(projectId);
    } catch (err) {
      console.warn(`[Thumbnail] Could not start dev server for ${projectId}:`, err);
      return false;
    }
    startedByUs = !startAlreadyInFlight;
    internalUrl = await getDevServerInternalUrlWhenReady(projectId);
  }

  try {
    if (!internalUrl) {
      console.warn(`[Thumbnail] Dev server for ${projectId} did not become ready — skipping capture`);
      return false;
    }
    return await captureAndPersistThumbnail(
      projectId,
      `${internalUrl}/preview/${projectId}/`,
      opts,
    );
  } catch (err) {
    console.warn(`[Thumbnail] Capture failed for ${projectId}:`, err);
    return false;
  } finally {
    if (startedByUs) {
      await stopDevServer(projectId).catch(() => {});
    }
  }
}

/**
 * Periodic backfill: find projects with no usable thumbnail on disk and
 * capture each one via `captureThumbnailEnsuringServer` — which starts
 * the project's dev server when it isn't running, so idle projects heal
 * too instead of being skipped forever. Two groups need healing:
 *
 *   1. `thumbnail_url` is still NULL — the original
 *      `scheduleThumbnailCapture` call after chat completion either fired
 *      before the Puppeteer Chrome libs were installed, or hit a
 *      transient Chrome launch error.
 *   2. `thumbnail_url` is set but the PNG file is gone. Thumbnails live
 *      on the container's ephemeral disk (`thumbnails/<projectId>.png`),
 *      so every redeploy wipes them while the DB row survives — and the
 *      GET route checks only file existence, so those projects would
 *      404 forever if the sweep only looked at NULL URLs.
 *
 * Caps at 10 captures per sweep (shared across both groups) so a
 * backlog can't stall the API event loop. Captures run strictly
 * sequentially (awaited in the loop): each one may spin up an ephemeral
 * dev server plus a Chrome capture, and running two at once is a memory
 * risk in the API container. A failed capture changes nothing on disk
 * or in the DB, so the next sweep retries the project.
 */
export async function backfillMissingThumbnails(maxPerSweep = 10): Promise<number> {
  try {
    // Same lazy-import pattern as captureAndPersistThumbnail: keeps the
    // Puppeteer module out of this file's static import graph.
    // `thumbnailExists` is the exact check the GET route uses, against
    // the exact file the route serves (`thumbnails/<projectId>.png`).
    const { thumbnailExists } = await import("../thumbnails/capture.js");

    const missingUrl = await sql<{ id: string }[]>`
      SELECT id FROM projects
      WHERE thumbnail_url IS NULL
        AND deleted_at IS NULL
      ORDER BY updated_at DESC
      LIMIT ${maxPerSweep * 4}
    `;

    const withUrl = await sql<{ id: string }[]>`
      SELECT id FROM projects
      WHERE thumbnail_url IS NOT NULL
        AND deleted_at IS NULL
      ORDER BY updated_at DESC
      LIMIT ${maxPerSweep * 4}
    `;
    const missingFile = withUrl.filter(({ id }) => !thumbnailExists(id));

    const candidates = [...missingUrl, ...missingFile];
    let attempted = 0;
    let captured = 0;
    for (const { id } of candidates) {
      if (attempted >= maxPerSweep) break;
      attempted++;
      if (await captureThumbnailEnsuringServer(id)) captured++;
    }
    if (attempted > 0) {
      console.log(`[Thumbnail] backfill sweep attempted ${attempted} captures, ${captured} succeeded`);
    }
    return captured;
  } catch (err) {
    console.warn("[Thumbnail] backfill sweep failed:", err);
    return 0;
  }
}

/**
 * Start the periodic thumbnail backfill sweeper. Called once from API
 * init; runs every 10 minutes. The first sweep runs after a 30s warmup
 * so the API doesn't compete with the rest of startup work.
 */
export function startThumbnailBackfillSweeper(): void {
  console.log("[Thumbnail] backfill sweeper started");
  const FIRST_SWEEP_DELAY_MS = 30_000;
  const SWEEP_INTERVAL_MS = 10 * 60_000;
  setTimeout(() => {
    void backfillMissingThumbnails();
    setInterval(() => { void backfillMissingThumbnails(); }, SWEEP_INTERVAL_MS);
  }, FIRST_SWEEP_DELAY_MS);
}
