import {
  execFile,
  spawn,
  type ChildProcessByStdio,
} from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { promisify } from 'node:util';
import express, { type Request, type Response, type Router } from 'express';

const execFileAsync = promisify(execFile);

const JOB_ID_RE = /^[a-f0-9-]{36}$/;
const JOB_TTL_MS = 15 * 60 * 1000;
const MAX_CONCURRENT_JOBS = 2;

export const DEFAULT_X264_CRF = 18;
export const DEFAULT_FFMPEG_FILENAME = 'subway-call-2520x1080-24fps-crf18.mp4';

export interface FfmpegCapabilityInfo {
  available: boolean;
  ffmpegVersion?: string;
  hasLibx264: boolean;
  hasAac: boolean;
  reason?: string;
}

export interface StartExportJobParams {
  width: number;
  height: number;
  fps: number;
  crf?: number;
  hasAudio: boolean;
  filename?: string;
}

interface ExportJob {
  id: string;
  dirPath: string;
  audioPath: string;
  outputPath: string;
  filename: string;
  width: number;
  height: number;
  fps: number;
  crf: number;
  hasAudio: boolean;
  audioFinalized: boolean;
  framesReceived: number;
  process: ChildProcessByStdio<Writable, null, Readable> | null;
  processExitPromise: Promise<void> | null;
  stderrTail: string;
  completed: boolean;
  outputSizeBytes: number;
  lastActivityAt: number;
  aborted: boolean;
}

let cachedCapability: FfmpegCapabilityInfo | null = null;
const jobs = new Map<string, ExportJob>();

function appendStderrTail(prev: string, chunk: Buffer): string {
  const combined = prev + chunk.toString('utf8');
  return combined.length > 4000 ? combined.slice(-4000) : combined;
}

export function buildFfmpegArgs(params: {
  fps: number;
  crf: number;
  audioPath: string | null;
  outputPath: string;
}): string[] {
  const gopSize = Math.max(24, Math.round(params.fps * 2));
  const args: string[] = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    '-framerate',
    String(params.fps),
    '-i',
    'pipe:0',
  ];

  if (params.audioPath) {
    args.push('-i', params.audioPath);
  }

  args.push(
    '-map',
    '0:v:0',
  );

  if (params.audioPath) {
    args.push('-map', '1:a:0');
  }

  // Convert sRGB/BT.709 PNG frames with error-diffusion dithering into TV-range yuv420p,
  // then encode with libx264 CRF + aq-mode 3 (dark-scene variance AQ) to eliminate shadow banding.
  args.push(
    '-vf',
    'scale=in_color_matrix=bt709:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+error_diffusion,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    String(params.crf),
    '-profile:v',
    'high',
    '-level:v',
    '5.1',
    '-aq-mode',
    '3',
    '-aq-strength',
    '1.15',
    '-deblock',
    '-1:-1',
    '-g',
    String(gopSize),
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_range',
    'tv',
  );

  if (params.audioPath) {
    args.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2');
  }

  args.push('-movflags', '+faststart', params.outputPath);
  return args;
}

export async function checkFfmpegCapabilities(forceRefresh = false): Promise<FfmpegCapabilityInfo> {
  if (cachedCapability && !forceRefresh) {
    return cachedCapability;
  }

  try {
    const [{ stdout: versionOut }, { stdout: encodersOut }] = await Promise.all([
      execFileAsync('ffmpeg', ['-version'], { timeout: 5000 }),
      execFileAsync('ffmpeg', ['-hide_banner', '-encoders'], { timeout: 5000 }),
    ]);

    const firstLine = versionOut.split('\n')[0]?.trim() ?? 'ffmpeg';
    const hasLibx264 = /\blibx264\b/.test(encodersOut);
    const hasAac = /\baac\b/.test(encodersOut);

    if (!hasLibx264) {
      cachedCapability = {
        available: false,
        ffmpegVersion: firstLine,
        hasLibx264: false,
        hasAac,
        reason: 'FFmpeg is installed but libx264 encoder support is missing.',
      };
      return cachedCapability;
    }

    cachedCapability = {
      available: true,
      ffmpegVersion: firstLine,
      hasLibx264,
      hasAac,
    };
    return cachedCapability;
  } catch {
    cachedCapability = {
      available: false,
      hasLibx264: false,
      hasAac: false,
      reason: 'Server FFmpeg binary is unavailable.',
    };
    return cachedCapability;
  }
}

export async function cancelExportJob(jobId: string): Promise<void> {
  await cleanupJob(validateJobId(jobId));
}

async function cleanupJob(jobId: string): Promise<void> {
  const job = jobs.get(jobId);
  if (!job) return;
  jobs.delete(jobId);
  job.aborted = true;

  if (job.process && job.process.exitCode === null && !job.process.killed) {
    try {
      job.process.stdin.destroy();
    } catch {
      // Ignore stdin destroy failure
    }
    try {
      job.process.kill('SIGTERM');
    } catch {
      // Ignore SIGTERM failure
    }
  }

  await fsp.rm(job.dirPath, { recursive: true, force: true }).catch(() => {});
}

function sweepExpiredJobs(): void {
  const now = Date.now();
  for (const [jobId, job] of jobs.entries()) {
    if (now - job.lastActivityAt > JOB_TTL_MS) {
      void cleanupJob(jobId);
    }
  }
}

const sweepTimer = setInterval(sweepExpiredJobs, 60_000);
sweepTimer.unref();

function validateJobId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !JOB_ID_RE.test(rawId)) {
    throw new Error('Invalid export job identifier.');
  }
  return rawId;
}

function getActiveJobOrThrow(rawId: unknown): ExportJob {
  const jobId = validateJobId(rawId);
  const job = jobs.get(jobId);
  if (!job || job.aborted) {
    throw new Error('Export job not found or expired.');
  }
  job.lastActivityAt = Date.now();
  return job;
}

function ensureFfmpegSpawned(
  job: ExportJob,
): ChildProcessByStdio<Writable, null, Readable> {
  if (job.process) {
    return job.process;
  }

  const audioInput = job.hasAudio && job.audioFinalized ? job.audioPath : null;
  const args = buildFfmpegArgs({
    fps: job.fps,
    crf: job.crf,
    audioPath: audioInput,
    outputPath: job.outputPath,
  });

  const child = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  child.stderr.on('data', (chunk: Buffer) => {
    job.stderrTail = appendStderrTail(job.stderrTail, chunk);
  });

  job.processExitPromise = new Promise<void>((resolve, reject) => {
    child.once('error', (err) => {
      reject(err);
    });
    child.once('close', (code, signal) => {
      if (job.aborted) {
        resolve();
        return;
      }
      if (code === 0) {
        resolve();
      } else {
        const detail = job.stderrTail.trim().split('\n').slice(-2).join(' | ');
        reject(
          new Error(
            `FFmpeg exited with code ${code ?? 'null'}${signal ? ` (${signal})` : ''}${
              detail ? `: ${detail}` : ''
            }`,
          ),
        );
      }
    });
  });

  job.process = child;
  return child;
}

export async function createExportJob(params: StartExportJobParams): Promise<{
  jobId: string;
  crf: number;
}> {
  sweepExpiredJobs();

  const activeEncodingCount = Array.from(jobs.values()).filter((j) => !j.completed).length;
  if (activeEncodingCount >= MAX_CONCURRENT_JOBS) {
    throw new Error('An MP4 export is already in progress on the server.');
  }

  const cap = await checkFfmpegCapabilities();
  if (!cap.available) {
    throw new Error(cap.reason ?? 'FFmpeg libx264 is unavailable.');
  }

  const width = Math.round(Number(params.width));
  const height = Math.round(Number(params.height));
  const fps = Math.round(Number(params.fps));
  const crf = Math.round(Number(params.crf ?? DEFAULT_X264_CRF));

  if (!Number.isFinite(width) || width < 320 || width > 3840) {
    throw new Error('Export width must be between 320 and 3840.');
  }
  if (!Number.isFinite(height) || height < 180 || height > 2160) {
    throw new Error('Export height must be between 180 and 2160.');
  }
  if (!Number.isFinite(fps) || fps < 12 || fps > 60) {
    throw new Error('Export frame rate must be between 12 and 60 fps.');
  }
  if (!Number.isFinite(crf) || crf < 12 || crf > 28) {
    throw new Error('CRF quality must be between 12 and 28.');
  }

  const rawFilename = typeof params.filename === 'string' ? path.basename(params.filename) : '';
  const safeFilename = /^[a-zA-Z0-9._-]{1,120}\.mp4$/.test(rawFilename)
    ? rawFilename
    : DEFAULT_FFMPEG_FILENAME;

  const jobId = randomUUID();
  const dirPath = await fsp.mkdtemp(path.join(os.tmpdir(), `subway-call-mp4-${jobId}-`));
  const audioPath = path.join(dirPath, 'soundtrack.wav');
  const outputPath = path.join(dirPath, safeFilename);

  const job: ExportJob = {
    id: jobId,
    dirPath,
    audioPath,
    outputPath,
    filename: safeFilename,
    width,
    height,
    fps,
    crf,
    hasAudio: Boolean(params.hasAudio),
    audioFinalized: !params.hasAudio,
    framesReceived: 0,
    process: null,
    processExitPromise: null,
    stderrTail: '',
    completed: false,
    outputSizeBytes: 0,
    lastActivityAt: Date.now(),
    aborted: false,
  };

  jobs.set(jobId, job);
  return { jobId, crf };
}

export async function appendAudioChunk(
  jobId: string,
  chunk: Buffer,
  isFinal: boolean,
): Promise<void> {
  const job = getActiveJobOrThrow(jobId);
  if (job.process) {
    throw new Error('Cannot upload audio after video encoding has started.');
  }
  if (chunk.length > 0) {
    await fsp.appendFile(job.audioPath, chunk);
  }
  if (isFinal) {
    job.audioFinalized = true;
  }
}

export async function appendFrameBatch(
  jobId: string,
  pngBatchBuffer: Buffer,
  frameCount: number,
): Promise<{ framesReceived: number }> {
  const job = getActiveJobOrThrow(jobId);
  if (job.completed) {
    throw new Error('Export job has already finished.');
  }
  if (job.hasAudio && !job.audioFinalized) {
    throw new Error('Audio track must be finalized before streaming video frames.');
  }

  const child = ensureFfmpegSpawned(job);
  if (child.exitCode !== null) {
    await job.processExitPromise;
    throw new Error('FFmpeg terminated unexpectedly before receiving all frames.');
  }

  if (pngBatchBuffer.length > 0) {
    const canContinue = child.stdin.write(pngBatchBuffer);
    if (!canContinue) {
      await Promise.race([
        once(child.stdin, 'drain'),
        job.processExitPromise ?? Promise.resolve(),
      ]);
    }
  }

  job.framesReceived += Math.max(1, Math.round(frameCount));
  job.lastActivityAt = Date.now();
  return { framesReceived: job.framesReceived };
}

export async function finishExportJob(jobId: string): Promise<{
  filename: string;
  sizeBytes: number;
  framesReceived: number;
  videoCodecLabel: string;
  audioCodecLabel: string | null;
}> {
  const job = getActiveJobOrThrow(jobId);
  if (job.framesReceived === 0 || !job.process || !job.processExitPromise) {
    throw new Error('No video frames were received for export.');
  }

  if (!job.completed) {
    job.process.stdin.end();
    await job.processExitPromise;
    const stat = await fsp.stat(job.outputPath);
    job.outputSizeBytes = stat.size;
    job.completed = true;
  }

  return {
    filename: job.filename,
    sizeBytes: job.outputSizeBytes,
    framesReceived: job.framesReceived,
    videoCodecLabel: `FFmpeg x264 CRF ${job.crf}`,
    audioCodecLabel: job.hasAudio ? 'AAC-LC 192k' : null,
  };
}

export function createFfmpegExportRouter(): Router {
  const router = express.Router();

  router.get('/capabilities', async (_req: Request, res: Response) => {
    const cap = await checkFfmpegCapabilities();
    res.json(cap);
  });

  router.post('/start', express.json({ limit: '16kb' }), async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<StartExportJobParams>;
      const started = await createExportJob({
        width: Number(body.width ?? 2520),
        height: Number(body.height ?? 1080),
        fps: Number(body.fps ?? 24),
        crf: body.crf !== undefined ? Number(body.crf) : DEFAULT_X264_CRF,
        hasAudio: Boolean(body.hasAudio ?? true),
        filename: typeof body.filename === 'string' ? body.filename : undefined,
      });
      res.json(started);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start FFmpeg export job.';
      const status = msg.includes('already in progress') ? 429 : 400;
      res.status(status).json({ error: msg });
    }
  });

  router.post(
    '/:jobId/audio',
    express.raw({ type: 'application/octet-stream', limit: '16mb' }),
    async (req: Request, res: Response) => {
      try {
        const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const isFinal = req.header('x-audio-final') !== '0';
        await appendAudioChunk(req.params.jobId, body, isFinal);
        res.json({ ok: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to store export audio chunk.';
        res.status(400).json({ error: msg });
      }
    },
  );

  router.post(
    '/:jobId/frames',
    express.raw({ type: 'application/octet-stream', limit: '48mb' }),
    async (req: Request, res: Response) => {
      try {
        const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const frameCount = Number(req.header('x-frame-count') ?? '1');
        const result = await appendFrameBatch(req.params.jobId, body, frameCount);
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to encode frame batch.';
        res.status(400).json({ error: msg });
      }
    },
  );

  router.post('/:jobId/finish', async (req: Request, res: Response) => {
    try {
      const summary = await finishExportJob(req.params.jobId);
      res.json(summary);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to finalize MP4 export.';
      res.status(500).json({ error: msg });
    }
  });

  router.get('/:jobId/download', (req: Request, res: Response) => {
    try {
      const job = getActiveJobOrThrow(req.params.jobId);
      if (!job.completed || !fs.existsSync(job.outputPath)) {
        res.status(404).json({ error: 'Exported MP4 file is not ready.' });
        return;
      }

      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${job.filename}"`,
      );
      res.setHeader('Content-Length', String(job.outputSizeBytes));

      const stream = fs.createReadStream(job.outputPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).end();
        }
      });
      stream.pipe(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export job not found.';
      res.status(404).json({ error: msg });
    }
  });

  router.delete('/:jobId', async (req: Request, res: Response) => {
    try {
      const jobId = validateJobId(req.params.jobId);
      await cleanupJob(jobId);
      res.json({ ok: true });
    } catch {
      res.status(400).json({ error: 'Invalid export job identifier.' });
    }
  });

  return router;
}
