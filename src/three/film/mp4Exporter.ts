import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import * as THREE from 'three';
import {
  OFFLINE_AUDIO_SAMPLE_RATE,
  renderOfflineFilmSoundtrack,
} from '../../audio/offlineAudioRenderer';
import {
  DEFAULT_SCORE_MODE,
  type FilmScoreMode,
} from '../../audio/synthwaveScoreTimeline';
import { DEFAULT_CUT_VERSION, type FilmCutVersion } from '../../data/shotList';
import { createFilmStageRuntime, type FilmStageRuntime } from './filmStageRuntime';
import { getMaxBuiltEndSec } from './shotDirector';

export const EXPORT_WIDTH = 2520;
export const EXPORT_HEIGHT = 1080;
export const EXPORT_FPS = 24;
export const EXPORT_VIDEO_BITRATE = 18_000_000;
export const EXPORT_FFMPEG_CRF = 18;
export const EXPORT_FILENAME = 'subway-call-2520x1080-24fps.mp4';
export const EXPORT_BEAT_TIMED_FILENAME = 'subway-call-beat-timed-2520x1080-24fps.mp4';
export const EXPORT_FFMPEG_FILENAME = 'subway-call-2520x1080-24fps-crf18.mp4';
export const EXPORT_BEAT_TIMED_FFMPEG_FILENAME =
  'subway-call-beat-timed-2520x1080-24fps-crf18.mp4';

const AUDIO_UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;
const PNG_BATCH_FRAME_COUNT = 8;

export type Mp4EncoderMode = 'ffmpeg-crf' | 'webcodecs-vbr';

export type Mp4ExportPhase =
  | 'preparing'
  | 'audio'
  | 'video'
  | 'muxing';

export interface Mp4ExportProgress {
  phase: Mp4ExportPhase;
  currentFrame: number;
  totalFrames: number;
  timeSec: number;
  totalDurationSec: number;
  shotCode: string;
  shotTitle: string;
  percent: number;
  elapsedMs: number;
}

export interface Mp4ExportResult {
  encoderMode: Mp4EncoderMode;
  blob: Blob | null;
  serverJobId?: string;
  serverDownloadUrl?: string;
  filename: string;
  sizeBytes: number;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSec: number;
  hasAudio: boolean;
  videoCodecLabel: string;
  audioCodecLabel: string | null;
  elapsedMs: number;
}

export interface Mp4ExportOptions {
  brightnessPct: number;
  audioVolume: number;
  scoreMode?: FilmScoreMode;
  cutVersion?: FilmCutVersion;
  musicEnabled?: boolean;
  encoderMode?: Mp4EncoderMode;
  crf?: number;
  signal?: AbortSignal;
  onProgress?: (progress: Mp4ExportProgress) => void;
}

interface NegotiatedVideoProfile {
  muxerCodec: 'avc' | 'vp9' | 'av1';
  codec: string;
  label: string;
  config: VideoEncoderConfig;
}

interface NegotiatedAudioProfile {
  muxerCodec: 'aac' | 'opus';
  codec: string;
  label: string;
  config: AudioEncoderConfig;
}

interface ServerFfmpegCapabilitiesResponse {
  available: boolean;
  ffmpegVersion?: string;
  hasLibx264: boolean;
  hasAac: boolean;
  reason?: string;
}

export function computeExportFrameCount(
  durationSec: number,
  fps = EXPORT_FPS,
): number {
  return Math.max(1, Math.round(durationSec * fps));
}

export function computeFrameTimestampUs(
  frameIndex: number,
  fps = EXPORT_FPS,
): number {
  return Math.round((frameIndex * 1_000_000) / fps);
}

export function computeFrameDurationUs(
  frameIndex: number,
  fps = EXPORT_FPS,
): number {
  return computeFrameTimestampUs(frameIndex + 1, fps) - computeFrameTimestampUs(frameIndex, fps);
}

/**
 * Encodes a mono/stereo channel pair (or Web Audio AudioBuffer-like object) into a 16-bit PCM RIFF/WAVE file.
 */
export function encodePcmChannelsToWav(
  channels: Float32Array[],
  sampleRate: number,
): Uint8Array<ArrayBuffer> {
  const numChannels = Math.min(2, Math.max(1, channels.length));
  const left = channels[0] ?? new Float32Array(0);
  const right = numChannels > 1 ? channels[1] : left;
  const frameCount = left.length;
  const outputChannels = 2;
  const bytesPerSample = 2;
  const dataByteLength = frameCount * outputChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, outputChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * outputChannels * bytesPerSample, true);
  view.setUint16(32, outputChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let writeOffset = 44;
  for (let i = 0; i < frameCount; i++) {
    const l = Math.max(-1, Math.min(1, left[i] ?? 0));
    const r = Math.max(-1, Math.min(1, right[i] ?? 0));
    view.setInt16(writeOffset, l < 0 ? Math.round(l * 0x8000) : Math.round(l * 0x7fff), true);
    view.setInt16(
      writeOffset + 2,
      r < 0 ? Math.round(r * 0x8000) : Math.round(r * 0x7fff),
      true,
    );
    writeOffset += 4;
  }

  return new Uint8Array(buffer);
}

function encodeAudioBufferToWavBytes(audioBuffer: AudioBuffer): Uint8Array<ArrayBuffer> {
  const channels: Float32Array[] = [audioBuffer.getChannelData(0)];
  if (audioBuffer.numberOfChannels > 1) {
    channels.push(audioBuffer.getChannelData(1));
  }
  return encodePcmChannelsToWav(channels, audioBuffer.sampleRate);
}

async function negotiateVideoProfile(
  width: number,
  height: number,
  fps: number,
): Promise<NegotiatedVideoProfile> {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('WebCodecs VideoEncoder is not supported in this browser.');
  }

  const candidates: Array<{
    muxerCodec: 'avc' | 'vp9' | 'av1';
    codec: string;
    label: string;
    bitrate: number;
  }> = [
    { muxerCodec: 'avc', codec: 'avc1.640033', label: 'H.264 High L5.1', bitrate: EXPORT_VIDEO_BITRATE },
    { muxerCodec: 'avc', codec: 'avc1.4d0033', label: 'H.264 Main L5.1', bitrate: EXPORT_VIDEO_BITRATE },
    { muxerCodec: 'avc', codec: 'avc1.420033', label: 'H.264 Baseline L5.1', bitrate: EXPORT_VIDEO_BITRATE },
    { muxerCodec: 'avc', codec: 'avc1.640032', label: 'H.264 High L5.0', bitrate: 15_000_000 },
    { muxerCodec: 'avc', codec: 'avc1.4d0032', label: 'H.264 Main L5.0', bitrate: 15_000_000 },
    { muxerCodec: 'avc', codec: 'avc1.420032', label: 'H.264 Baseline L5.0', bitrate: 15_000_000 },
    { muxerCodec: 'vp9', codec: 'vp09.00.41.08', label: 'VP9', bitrate: 14_000_000 },
    { muxerCodec: 'av1', codec: 'av01.0.08M.08', label: 'AV1', bitrate: 12_000_000 },
  ];

  for (const candidate of candidates) {
    const config: VideoEncoderConfig = {
      codec: candidate.codec,
      width,
      height,
      bitrate: candidate.bitrate,
      framerate: fps,
      bitrateMode: 'variable',
      hardwareAcceleration: 'no-preference',
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported && support.config) {
        return {
          muxerCodec: candidate.muxerCodec,
          codec: candidate.codec,
          label: candidate.label,
          config: support.config,
        };
      }
    } catch {
      // Try next codec candidate
    }
  }

  throw new Error(
    `No compatible ${width}×${height} MP4 video encoder (H.264/VP9/AV1) was found in this browser.`,
  );
}

async function negotiateAudioProfile(
  sampleRate = OFFLINE_AUDIO_SAMPLE_RATE,
  numberOfChannels = 2,
): Promise<NegotiatedAudioProfile | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return null;
  }

  const candidates: Array<{
    muxerCodec: 'aac' | 'opus';
    codec: string;
    label: string;
    bitrate: number;
  }> = [
    { muxerCodec: 'aac', codec: 'mp4a.40.2', label: 'AAC-LC', bitrate: 192_000 },
    { muxerCodec: 'opus', codec: 'opus', label: 'Opus', bitrate: 160_000 },
  ];

  for (const candidate of candidates) {
    const config: AudioEncoderConfig = {
      codec: candidate.codec,
      sampleRate,
      numberOfChannels,
      bitrate: candidate.bitrate,
    };
    try {
      const support = await AudioEncoder.isConfigSupported(config);
      if (support.supported && support.config) {
        return {
          muxerCodec: candidate.muxerCodec,
          codec: candidate.codec,
          label: candidate.label,
          config: support.config,
        };
      }
    } catch {
      // Try next audio codec candidate
    }
  }

  return null;
}

async function probeServerFfmpegCapabilities(): Promise<ServerFfmpegCapabilitiesResponse> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch('/api/export/mp4/capabilities', {
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        available: false,
        hasLibx264: false,
        hasAac: false,
        reason: `Server FFmpeg endpoint returned HTTP ${response.status}.`,
      };
    }
    return (await response.json()) as ServerFfmpegCapabilitiesResponse;
  } catch {
    return {
      available: false,
      hasLibx264: false,
      hasAac: false,
      reason: 'Server FFmpeg encoding endpoint is not reachable.',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export interface Mp4CapabilityCheck {
  supported: boolean;
  reason?: string;
  videoCodecLabel?: string;
  audioCodecLabel?: string | null;
  ffmpegAvailable: boolean;
  ffmpegCodecLabel?: string;
  ffmpegAudioLabel?: string | null;
  ffmpegReason?: string;
  webcodecsAvailable: boolean;
  webcodecsCodecLabel?: string;
  webcodecsAudioLabel?: string | null;
  webcodecsReason?: string;
}

export async function checkMp4ExportSupport(): Promise<Mp4CapabilityCheck> {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      reason: 'Browser environment required.',
      ffmpegAvailable: false,
      webcodecsAvailable: false,
    };
  }
  const probeCanvas = document.createElement('canvas');
  const hasWebGl = Boolean(
    probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl'),
  );
  if (!hasWebGl) {
    return {
      supported: false,
      reason: 'WebGL is unavailable in this browser.',
      ffmpegAvailable: false,
      webcodecsAvailable: false,
    };
  }

  const [ffmpegCap, webcodecsCheck] = await Promise.all([
    probeServerFfmpegCapabilities(),
    (async () => {
      if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
        return {
          available: false as const,
          reason: 'WebCodecs VideoEncoder is not supported in this browser.',
        };
      }
      try {
        const videoProfile = await negotiateVideoProfile(
          EXPORT_WIDTH,
          EXPORT_HEIGHT,
          EXPORT_FPS,
        );
        const audioProfile = await negotiateAudioProfile(OFFLINE_AUDIO_SAMPLE_RATE, 2);
        return {
          available: true as const,
          videoCodecLabel: videoProfile.label,
          audioCodecLabel: audioProfile?.label ?? null,
        };
      } catch (err) {
        return {
          available: false as const,
          reason: err instanceof Error ? err.message : 'Unable to initialize WebCodecs encoder.',
        };
      }
    })(),
  ]);

  const ffmpegAvailable = Boolean(ffmpegCap.available && ffmpegCap.hasLibx264);
  const ffmpegCodecLabel = ffmpegAvailable ? `FFmpeg x264 CRF ${EXPORT_FFMPEG_CRF}` : undefined;
  const ffmpegAudioLabel = ffmpegAvailable && ffmpegCap.hasAac ? 'AAC-LC 192k' : null;
  const webcodecsAvailable = webcodecsCheck.available;

  const supported = ffmpegAvailable || webcodecsAvailable;
  const preferredVideoLabel = ffmpegAvailable
    ? ffmpegCodecLabel
    : webcodecsCheck.available
      ? webcodecsCheck.videoCodecLabel
      : undefined;
  const preferredAudioLabel = ffmpegAvailable
    ? ffmpegAudioLabel
    : webcodecsCheck.available
      ? webcodecsCheck.audioCodecLabel
      : null;

  return {
    supported,
    reason: supported
      ? undefined
      : ffmpegCap.reason ?? webcodecsCheck.reason ?? 'No MP4 encoder available.',
    videoCodecLabel: preferredVideoLabel,
    audioCodecLabel: preferredAudioLabel,
    ffmpegAvailable,
    ffmpegCodecLabel,
    ffmpegAudioLabel,
    ffmpegReason: ffmpegCap.reason,
    webcodecsAvailable,
    webcodecsCodecLabel: webcodecsCheck.available ? webcodecsCheck.videoCodecLabel : undefined,
    webcodecsAudioLabel: webcodecsCheck.available ? webcodecsCheck.audioCodecLabel : null,
    webcodecsReason: webcodecsCheck.available ? undefined : webcodecsCheck.reason,
  };
}

export async function deleteFfmpegExportJob(jobId: string): Promise<void> {
  try {
    await fetch(`/api/export/mp4/${encodeURIComponent(jobId)}`, {
      method: 'DELETE',
      keepalive: true,
    });
  } catch {
    // Best-effort cleanup
  }
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

async function waitForQueueDrain(
  getQueueSize: () => number,
  maxQueueSize: number,
  signal?: AbortSignal,
  getError?: () => Error | null,
): Promise<void> {
  while (getQueueSize() > maxQueueSize) {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled by user.', 'AbortError');
    }
    const err = getError?.();
    if (err) throw err;
    await new Promise((resolve) => window.setTimeout(resolve, 4));
  }
}

async function encodeOfflineAudioBuffer(
  audioBuffer: AudioBuffer,
  audioEncoder: AudioEncoder,
  signal?: AbortSignal,
  getError?: () => Error | null,
): Promise<void> {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const totalSamples = audioBuffer.length;
  const chunkFrames = 4096;

  const left = audioBuffer.getChannelData(0);
  const right = numChannels > 1 ? audioBuffer.getChannelData(1) : left;

  for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled by user.', 'AbortError');
    }
    const err = getError?.();
    if (err) throw err;

    const frameCount = Math.min(chunkFrames, totalSamples - offset);
    const planar = new Float32Array(frameCount * 2);
    planar.set(left.subarray(offset, offset + frameCount), 0);
    planar.set(right.subarray(offset, offset + frameCount), frameCount);

    const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frameCount,
      numberOfChannels: 2,
      timestamp: timestampUs,
      data: planar,
    });

    audioEncoder.encode(audioData);
    audioData.close();

    await waitForQueueDrain(
      () => audioEncoder.encodeQueueSize,
      8,
      signal,
      getError,
    );
  }

  await audioEncoder.flush();
}

function createExportStageSurfaces(): {
  renderCanvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  compositeCanvas: HTMLCanvasElement;
  compositeCtx: CanvasRenderingContext2D;
  stageRuntime: FilmStageRuntime;
} {
  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = EXPORT_WIDTH;
  renderCanvas.height = EXPORT_HEIGHT;

  const renderer = new THREE.WebGLRenderer({
    canvas: renderCanvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setPixelRatio(1);
  renderer.setSize(EXPORT_WIDTH, EXPORT_HEIGHT, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = EXPORT_WIDTH;
  compositeCanvas.height = EXPORT_HEIGHT;
  const compositeCtx = compositeCanvas.getContext('2d', { alpha: false });
  if (!compositeCtx) {
    renderer.dispose();
    throw new Error('Could not initialize 2D compositing surface for MP4 export.');
  }

  const stageRuntime = createFilmStageRuntime({
    renderer,
    width: EXPORT_WIDTH,
    height: EXPORT_HEIGHT,
    enableShadows: true,
    enablePostProcessing: true,
    shadowMapSize: 2048,
  });

  return {
    renderCanvas,
    renderer,
    compositeCanvas,
    compositeCtx,
    stageRuntime,
  };
}

function disposeExportStageSurfaces(
  stageRuntime: FilmStageRuntime,
  renderer: THREE.WebGLRenderer,
): void {
  stageRuntime.dispose();
  const gl = renderer.getContext();
  renderer.dispose();
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}

function renderCompositeFrame(
  stageRuntime: FilmStageRuntime,
  renderCanvas: HTMLCanvasElement,
  compositeCtx: CanvasRenderingContext2D,
  frameIdx: number,
  totalDurationSec: number,
  brightnessPct: number,
  cutVersion: FilmCutVersion,
) {
  const timeSec = Math.min(totalDurationSec, frameIdx / EXPORT_FPS);
  const ev = stageRuntime.applyAndRender(timeSec, brightnessPct, cutVersion);

  compositeCtx.setTransform(1, 0, 0, 1, 0, 0);
  compositeCtx.fillStyle = '#000000';
  compositeCtx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);

  if (ev.camera.mirrorX) {
    compositeCtx.save();
    compositeCtx.translate(EXPORT_WIDTH, 0);
    compositeCtx.scale(-1, 1);
    compositeCtx.drawImage(renderCanvas, 0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
    compositeCtx.restore();
  } else {
    compositeCtx.drawImage(renderCanvas, 0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
  }

  if (ev.masterFade < 0.999) {
    const blackOpacity = Math.max(0, Math.min(1, 1 - ev.masterFade));
    compositeCtx.fillStyle = `rgba(0, 0, 0, ${blackOpacity})`;
    compositeCtx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
  }

  if (ev.subtitle && ev.subtitle.opacity > 0.002) {
    const alpha = Math.max(0, Math.min(1, ev.subtitle.opacity * 0.95));
    compositeCtx.save();
    compositeCtx.font = '500 34px "Inter", "Segoe UI", system-ui, sans-serif';
    compositeCtx.textAlign = 'center';
    compositeCtx.textBaseline = 'alphabetic';
    compositeCtx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    compositeCtx.shadowBlur = 12;
    compositeCtx.shadowOffsetX = 0;
    compositeCtx.shadowOffsetY = 2;
    compositeCtx.fillStyle = `rgba(244, 244, 248, ${alpha})`;
    compositeCtx.fillText(ev.subtitle.text, EXPORT_WIDTH * 0.5, EXPORT_HEIGHT * 0.925);
    compositeCtx.restore();
  }

  return { timeSec, ev };
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode rendered WebGL frame as PNG.'));
      }
    }, 'image/png');
  });
}

async function readJsonError(response: Response, fallback: string): Promise<string> {
  try {
    const parsed = (await response.json()) as { error?: string };
    return parsed.error || fallback;
  } catch {
    return `${fallback} (HTTP ${response.status})`;
  }
}

async function exportFilmViaFfmpegCrf({
  brightnessPct,
  audioVolume,
  scoreMode,
  cutVersion,
  musicEnabled,
  crf = EXPORT_FFMPEG_CRF,
  signal,
  onProgress,
}: Mp4ExportOptions): Promise<Mp4ExportResult> {
  const resolvedScoreMode: FilmScoreMode =
    scoreMode ?? (musicEnabled === false ? 'off' : DEFAULT_SCORE_MODE);
  const resolvedCutVersion: FilmCutVersion = cutVersion ?? DEFAULT_CUT_VERSION;
  const targetFilename =
    resolvedCutVersion === 'beat-timed'
      ? EXPORT_BEAT_TIMED_FFMPEG_FILENAME
      : EXPORT_FFMPEG_FILENAME;
  const startPerf = performance.now();
  const totalDurationSec = getMaxBuiltEndSec(resolvedCutVersion);
  const totalFrames = computeExportFrameCount(totalDurationSec, EXPORT_FPS);

  const checkAbort = () => {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled by user.', 'AbortError');
    }
  };

  onProgress?.({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    timeSec: 0,
    totalDurationSec,
    shotCode: '0a',
    shotTitle: `Initializing FFmpeg x264 CRF ${crf} Stage`,
    percent: 1,
    elapsedMs: performance.now() - startPerf,
  });

  checkAbort();

  const startRes = await fetch('/api/export/mp4/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      width: EXPORT_WIDTH,
      height: EXPORT_HEIGHT,
      fps: EXPORT_FPS,
      crf,
      hasAudio: true,
      filename: targetFilename,
    }),
    signal,
  });
  if (!startRes.ok) {
    throw new Error(await readJsonError(startRes, 'Unable to start server FFmpeg export job.'));
  }

  const { jobId } = (await startRes.json()) as { jobId: string; crf: number };
  let finishedSuccessfully = false;

  try {
    checkAbort();

    onProgress?.({
      phase: 'audio',
      currentFrame: 0,
      totalFrames,
      timeSec: 0,
      totalDurationSec,
      shotCode: '0a',
      shotTitle: 'Synthesizing 2:17 Procedural Soundtrack',
      percent: 3,
      elapsedMs: performance.now() - startPerf,
    });

    const renderedAudioBuffer = await renderOfflineFilmSoundtrack({
      durationSec: totalDurationSec,
      brightnessPct,
      volume: audioVolume > 0.02 ? audioVolume : 0.78,
      sampleRate: OFFLINE_AUDIO_SAMPLE_RATE,
      scoreMode: resolvedScoreMode,
      cutVersion: resolvedCutVersion,
      signal,
      onProgress: (fraction) => {
        onProgress?.({
          phase: 'audio',
          currentFrame: 0,
          totalFrames,
          timeSec: fraction * totalDurationSec,
          totalDurationSec,
          shotCode: '0a',
          shotTitle: 'Synthesizing 2:17 Procedural Soundtrack',
          percent: 3 + Math.round(fraction * 2),
          elapsedMs: performance.now() - startPerf,
        });
      },
    });
    checkAbort();

    onProgress?.({
      phase: 'preparing',
      currentFrame: 0,
      totalFrames,
      timeSec: 0,
      totalDurationSec,
      shotCode: '0a',
      shotTitle: 'Uploading Soundtrack & Compiling 3D Stage',
      percent: 5,
      elapsedMs: performance.now() - startPerf,
    });

    const wavBytes = encodeAudioBufferToWavBytes(renderedAudioBuffer);
    for (let offset = 0; offset < wavBytes.byteLength; offset += AUDIO_UPLOAD_CHUNK_BYTES) {
      checkAbort();
      const end = Math.min(wavBytes.byteLength, offset + AUDIO_UPLOAD_CHUNK_BYTES);
      const isFinal = end >= wavBytes.byteLength;
      const chunkBody = wavBytes.slice(offset, end);
      const chunkRes = await fetch(`/api/export/mp4/${encodeURIComponent(jobId)}/audio`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Audio-Final': isFinal ? '1' : '0',
        },
        body: chunkBody,
        signal,
      });
      if (!chunkRes.ok) {
        throw new Error(await readJsonError(chunkRes, 'Failed to upload soundtrack audio.'));
      }
    }

    const { renderCanvas, renderer, compositeCanvas, compositeCtx, stageRuntime } =
      createExportStageSurfaces();

    let pendingUpload: Promise<void> | null = null;

    try {
      stageRuntime.compileInitial();

      let batchBlobs: Blob[] = [];
      let batchByteCount = 0;

      const flushBatch = async () => {
        if (batchBlobs.length === 0) return;
        const blobsToSend = batchBlobs;
        batchBlobs = [];
        batchByteCount = 0;
        if (pendingUpload) {
          await pendingUpload;
        }
        const payload = new Blob(blobsToSend, { type: 'application/octet-stream' });
        const frameCount = blobsToSend.length;
        pendingUpload = (async () => {
          const batchRes = await fetch(`/api/export/mp4/${encodeURIComponent(jobId)}/frames`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
              'X-Frame-Count': String(frameCount),
            },
            body: payload,
            signal,
          });
          if (!batchRes.ok) {
            throw new Error(await readJsonError(batchRes, 'Server FFmpeg frame encoding failed.'));
          }
        })();
      };

      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        checkAbort();

        const { timeSec, ev } = renderCompositeFrame(
          stageRuntime,
          renderCanvas,
          compositeCtx,
          frameIdx,
          totalDurationSec,
          brightnessPct,
          resolvedCutVersion,
        );

        const pngBlob = await canvasToPngBlob(compositeCanvas);
        batchBlobs.push(pngBlob);
        batchByteCount += pngBlob.size;

        if (batchBlobs.length >= PNG_BATCH_FRAME_COUNT || batchByteCount >= 14 * 1024 * 1024) {
          await flushBatch();
        }

        onProgress?.({
          phase: 'video',
          currentFrame: frameIdx + 1,
          totalFrames,
          timeSec,
          totalDurationSec,
          shotCode: ev.shot.code,
          shotTitle: ev.shot.title,
          percent: 6 + Math.round(((frameIdx + 1) / totalFrames) * 86),
          elapsedMs: performance.now() - startPerf,
        });

        await yieldToMainThread();
      }

      await flushBatch();
      if (pendingUpload) {
        await pendingUpload;
      }

      checkAbort();

      const emitMuxingProgress = () => {
        onProgress?.({
          phase: 'muxing',
          currentFrame: totalFrames,
          totalFrames,
          timeSec: totalDurationSec,
          totalDurationSec,
          shotCode: '11',
          shotTitle: `Finalizing x264 CRF ${crf} MP4`,
          percent: 96,
          elapsedMs: performance.now() - startPerf,
        });
      };
      emitMuxingProgress();
      const muxTimer = window.setInterval(emitMuxingProgress, 500);

      let finishRes: Response;
      try {
        finishRes = await fetch(`/api/export/mp4/${encodeURIComponent(jobId)}/finish`, {
          method: 'POST',
          signal,
        });
      } finally {
        window.clearInterval(muxTimer);
      }
      if (!finishRes.ok) {
        throw new Error(await readJsonError(finishRes, 'Failed to finalize FFmpeg MP4.'));
      }

      const summary = (await finishRes.json()) as {
        filename: string;
        sizeBytes: number;
        framesReceived: number;
        videoCodecLabel: string;
        audioCodecLabel: string | null;
      };

      finishedSuccessfully = true;

      return {
        encoderMode: 'ffmpeg-crf',
        blob: null,
        serverJobId: jobId,
        serverDownloadUrl: `/api/export/mp4/${encodeURIComponent(jobId)}/download`,
        filename: summary.filename || targetFilename,
        sizeBytes: summary.sizeBytes,
        width: EXPORT_WIDTH,
        height: EXPORT_HEIGHT,
        fps: EXPORT_FPS,
        totalFrames,
        durationSec: totalDurationSec,
        hasAudio: Boolean(summary.audioCodecLabel),
        videoCodecLabel: summary.videoCodecLabel,
        audioCodecLabel: summary.audioCodecLabel,
        elapsedMs: performance.now() - startPerf,
      };
    } finally {
      await (pendingUpload as Promise<void> | null)?.catch(() => {});
      disposeExportStageSurfaces(stageRuntime, renderer);
    }
  } finally {
    if (!finishedSuccessfully) {
      void deleteFfmpegExportJob(jobId);
    }
  }
}

async function exportFilmViaWebCodecs({
  brightnessPct,
  audioVolume,
  scoreMode,
  cutVersion,
  musicEnabled,
  signal,
  onProgress,
}: Mp4ExportOptions): Promise<Mp4ExportResult> {
  const resolvedScoreMode: FilmScoreMode =
    scoreMode ?? (musicEnabled === false ? 'off' : DEFAULT_SCORE_MODE);
  const resolvedCutVersion: FilmCutVersion = cutVersion ?? DEFAULT_CUT_VERSION;
  const targetFilename =
    resolvedCutVersion === 'beat-timed' ? EXPORT_BEAT_TIMED_FILENAME : EXPORT_FILENAME;
  const startPerf = performance.now();
  const totalDurationSec = getMaxBuiltEndSec(resolvedCutVersion);
  const totalFrames = computeExportFrameCount(totalDurationSec, EXPORT_FPS);

  const checkAbort = () => {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled by user.', 'AbortError');
    }
  };

  onProgress?.({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    timeSec: 0,
    totalDurationSec,
    shotCode: '0a',
    shotTitle: 'Initializing 2520×1080 Stage',
    percent: 1,
    elapsedMs: performance.now() - startPerf,
  });

  checkAbort();

  const videoProfile = await negotiateVideoProfile(
    EXPORT_WIDTH,
    EXPORT_HEIGHT,
    EXPORT_FPS,
  );
  const audioProfile = await negotiateAudioProfile(OFFLINE_AUDIO_SAMPLE_RATE, 2);

  checkAbort();

  let renderedAudioBuffer: AudioBuffer | null = null;
  if (audioProfile) {
    onProgress?.({
      phase: 'audio',
      currentFrame: 0,
      totalFrames,
      timeSec: 0,
      totalDurationSec,
      shotCode: '0a',
      shotTitle: 'Synthesizing 2:17 Procedural Soundtrack',
      percent: 3,
      elapsedMs: performance.now() - startPerf,
    });
    renderedAudioBuffer = await renderOfflineFilmSoundtrack({
      durationSec: totalDurationSec,
      brightnessPct,
      volume: audioVolume > 0.02 ? audioVolume : 0.78,
      sampleRate: OFFLINE_AUDIO_SAMPLE_RATE,
      scoreMode: resolvedScoreMode,
      cutVersion: resolvedCutVersion,
      signal,
      onProgress: (fraction) => {
        onProgress?.({
          phase: 'audio',
          currentFrame: 0,
          totalFrames,
          timeSec: fraction * totalDurationSec,
          totalDurationSec,
          shotCode: '0a',
          shotTitle: 'Synthesizing 2:17 Procedural Soundtrack',
          percent: 3 + Math.round(fraction * 3),
          elapsedMs: performance.now() - startPerf,
        });
      },
    });
  }

  checkAbort();

  const { renderCanvas, renderer, compositeCanvas, compositeCtx, stageRuntime } =
    createExportStageSurfaces();

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: videoProfile.muxerCodec,
      width: EXPORT_WIDTH,
      height: EXPORT_HEIGHT,
      frameRate: EXPORT_FPS,
    },
    ...(audioProfile
      ? {
          audio: {
            codec: audioProfile.muxerCodec,
            numberOfChannels: 2,
            sampleRate: OFFLINE_AUDIO_SAMPLE_RATE,
          },
        }
      : {}),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encoderError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encoderError =
        err instanceof Error ? err : new Error(String(err ?? 'VideoEncoder failure'));
    },
  });

  let audioEncoder: AudioEncoder | null = null;

  try {
    videoEncoder.configure(videoProfile.config);

    if (audioProfile && renderedAudioBuffer) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          encoderError =
            err instanceof Error ? err : new Error(String(err ?? 'AudioEncoder failure'));
        },
      });
      audioEncoder.configure(audioProfile.config);
      await encodeOfflineAudioBuffer(
        renderedAudioBuffer,
        audioEncoder,
        signal,
        () => encoderError,
      );
      if (encoderError) throw encoderError;
    }

    stageRuntime.compileInitial();

    let prevShotCode = '';
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      checkAbort();
      if (encoderError) throw encoderError;

      const { timeSec, ev } = renderCompositeFrame(
        stageRuntime,
        renderCanvas,
        compositeCtx,
        frameIdx,
        totalDurationSec,
        brightnessPct,
        resolvedCutVersion,
      );

      const timestamp = computeFrameTimestampUs(frameIdx, EXPORT_FPS);
      const duration = computeFrameDurationUs(frameIdx, EXPORT_FPS);
      const isKeyFrame =
        frameIdx % (EXPORT_FPS * 2) === 0 || ev.shot.code !== prevShotCode;
      prevShotCode = ev.shot.code;

      const frame = new VideoFrame(compositeCanvas, { timestamp, duration });
      videoEncoder.encode(frame, { keyFrame: isKeyFrame });
      frame.close();

      await waitForQueueDrain(
        () => videoEncoder.encodeQueueSize,
        6,
        signal,
        () => encoderError,
      );

      onProgress?.({
        phase: 'video',
        currentFrame: frameIdx + 1,
        totalFrames,
        timeSec,
        totalDurationSec,
        shotCode: ev.shot.code,
        shotTitle: ev.shot.title,
        percent: 7 + Math.round(((frameIdx + 1) / totalFrames) * 88),
        elapsedMs: performance.now() - startPerf,
      });

      await yieldToMainThread();
    }

    checkAbort();
    if (encoderError) throw encoderError;

    onProgress?.({
      phase: 'muxing',
      currentFrame: totalFrames,
      totalFrames,
      timeSec: totalDurationSec,
      totalDurationSec,
      shotCode: '11',
      shotTitle: 'Finalizing MP4 Container',
      percent: 97,
      elapsedMs: performance.now() - startPerf,
    });

    await videoEncoder.flush();
    if (encoderError) throw encoderError;

    muxer.finalize();
    const blob = new Blob([target.buffer], { type: 'video/mp4' });

    return {
      encoderMode: 'webcodecs-vbr',
      blob,
      filename: targetFilename,
      sizeBytes: blob.size,
      width: EXPORT_WIDTH,
      height: EXPORT_HEIGHT,
      fps: EXPORT_FPS,
      totalFrames,
      durationSec: totalDurationSec,
      hasAudio: Boolean(audioProfile && renderedAudioBuffer),
      videoCodecLabel: videoProfile.label,
      audioCodecLabel: audioProfile?.label ?? null,
      elapsedMs: performance.now() - startPerf,
    };
  } finally {
    try {
      if (videoEncoder.state !== 'closed') {
        videoEncoder.close();
      }
    } catch {
      // Ignore encoder close error on abort
    }
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') {
        audioEncoder.close();
      }
    } catch {
      // Ignore encoder close error on abort
    }
    disposeExportStageSurfaces(stageRuntime, renderer);
  }
}

export async function exportFilmToMp4(options: Mp4ExportOptions): Promise<Mp4ExportResult> {
  if (options.encoderMode === 'webcodecs-vbr') {
    return exportFilmViaWebCodecs(options);
  }
  if (options.encoderMode === 'ffmpeg-crf') {
    return exportFilmViaFfmpegCrf(options);
  }
  const ffmpegCap = await probeServerFfmpegCapabilities();
  if (ffmpegCap.available && ffmpegCap.hasLibx264) {
    return exportFilmViaFfmpegCrf(options);
  }
  return exportFilmViaWebCodecs(options);
}
