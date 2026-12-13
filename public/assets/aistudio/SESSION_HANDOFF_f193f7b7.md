# Subway Call — Session Handoff & Technical Report

**Date**: December 13, 2026  
**Project**: *Subway Call* — Low-poly atmospheric urban horror 3D film (React 19, Three.js ^0.187.0, Web Audio API, Express + FFmpeg x264 CRF 18 backend)  
**Status**: All 20 shots active (137s / 2:17 duration, 3,288 frames @ 24 fps), 59/59 unit tests passing, zero lint/compile errors, and MP4 export stall resolved.

---

## 1. Why Do You See Your Internet Uploading During Export?

When you click **Start CRF 18 Export**, your browser is streaming video and audio data to the server backend over your internet connection.

### How the Two Export Modes Work:

1. **FFmpeg x264 · CRF 18 (Server Backend Encoding)**:
   - **Where it runs**: The Three.js WebGL frames and Web Audio soundtrack are generated in your local web browser. However, the high-end x264 encoder with dark-scene adaptive quantization (`aq-mode 3`) runs on the **Node/Express cloud server container** (`https://ais-dev-...run.app`).
   - **Why your internet uploads**:
     - First, your browser synthesizes the 48 kHz stereo 16-bit WAV soundtrack (~26.3 MB) and uploads it to `/api/export/mp4/:jobId/audio`.
     - Second, your browser renders each of the 3,288 frames at 2520×1080, encodes them as lossless PNGs, batches them into chunks (~14 MB per batch), and streams them via `POST /api/export/mp4/:jobId/frames` over HTTP.
     - Across the full 2:17 runtime, your browser uploads approximately **1.2 GB to 2.0 GB of raw PNG image data** to the cloud server so FFmpeg can pipe them into `libx264`.
   - **Advantage**: Film-industry x264 compression quality with zero color banding in dark alleys and stairwells.
   - **Tradeoff**: Consumes significant internet upload bandwidth.

2. **WebCodecs · 18 Mbps VBR (100% Client-Side In-Browser Encoding)**:
   - **Where it runs**: Completely inside your local browser using the WebCodecs `VideoEncoder` API and your computer's local GPU/CPU hardware encoder, muxed by `mp4-muxer`.
   - **Network usage**: **0 KB uploaded**. No frames and no audio ever leave your computer. The MP4 is generated directly in your browser's memory and saved straight to your downloads folder.
   - **Advantage**: Instant, uses zero internet bandwidth, and does not depend on cloud server connectivity.

---

## 2. Root Cause & Fix for the "Stuck at 3%" Export Stall

### Root Cause:
- In Chromium, scheduling thousands of transient Web Audio nodes (footsteps, water droplet pings, synth voices, bass notes, and modulated hums) across a single 137-second `OfflineAudioContext` caused Chrome's audio rendering graph to encounter an internal $O(N^2)$ evaluation overhead.
- Chrome continued evaluating all 15,000+ nodes even after their audio stopped playing, causing the 137s soundtrack synthesis to take several minutes or time out completely.
- Because progress was previously pinned at `3%` until audio synthesis finished, the export appeared completely frozen.

### The Fix:
1. **Time-Windowed Audio Scheduling with Auto-Cleanup**:
   - Refactored `src/audio/offlineAudioRenderer.ts` to schedule transient audio in 2-second quantum buckets using `ctx.suspend()` and `ctx.resume()`.
   - Each transient voice node group is automatically `.disconnect()`ed as soon as its audio tail finishes.
   - Deduplicated redundant pad chord frequency updates across the timeline.
   - Result: 137s soundtrack synthesis time dropped from **hanging indefinitely** to **~7.9 seconds** with live progress updates every 2 seconds.
2. **Granular Progress & Timer Updates**:
   - Added live percentage feedback during audio synthesis (3% → 5%), soundtrack upload & 3D stage compilation (5%), frame-by-frame rendering (6% → 92%), and final FFmpeg muxing (96%).
   - Added active timer updates so the elapsed seconds counter never freezes.
3. **Payload & Abort Hardening**:
   - Increased server Express raw body limit on `/:jobId/frames` to 48 MB to prevent HTTP 413 errors on high-detail frames.
   - Hoisted `pendingUpload` in `src/three/film/mp4Exporter.ts` and passed explicit `AbortError` DOMExceptions on cancellation, ensuring clean server-job teardown with zero unhandled promise rejections.

---

## 3. Current Project State

- **Film Length**: 20 shots spanning `0:00` to `2:17` (`137.0s` total runtime, 3,288 frames @ 24 fps).
- **Soundtrack & Audio**:
  - Default score mode: `'dynamic'` (Somber Dark 80 BPM until Shot 9d flashlight click at `1:53.3`, dropping instantly into Katana Synthwave 120 BPM).
  - Outro extension: Katana Synthwave drives energetically through Shot 10 (descent) and lingers through Shot 11a before a subterranean low-pass fade into the final blackout at 2:17.
  - Mix balance: First Call boosted +40%, rain hiss lowered to 0.18 base gain, soft droplet ping peaks.
- **Verification**:
  - `59 / 59` tests passing in `npm test`.
  - Zero lint warnings or compilation errors.
  - Headless Chromium end-to-end tests verify both FFmpeg CRF 18 server export and local WebCodecs export.

---

## 4. Next Steps for Next Session

1. **Export UI Bandwidth Indicator**:
   - Add a subtle helper note or tooltip next to the encoder selector in `ExportMp4Modal.tsx`:
     - `FFmpeg x264 CRF 18`: *"Best dark-scene quality (streams ~1.5 GB PNG data to server)"*
     - `WebCodecs 18 Mbps`: *"Zero internet upload (encodes 100% locally on your device)"*
   - Consider auto-selecting WebCodecs if the user is on a metered or slower internet connection.
2. **Alternative Low-Bandwidth Server Pipeline (Optional)**:
   - If the user prefers server FFmpeg CRF 18 without gigabytes of upload traffic, we can compress the client-to-server frames using canvas WebP (lossless/near-lossless `image/webp`) or JPEG 98 before POSTing, reducing upload bandwidth by 70–85%.
3. **Film Playback & Direct Viewing**:
   - The user can play the complete film in real-time in the `Film Player` tab with live 3D cameras, audio cues, and lighting.
