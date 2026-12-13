import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Film, X } from 'lucide-react';
import {
  checkMp4ExportSupport,
  computeExportFrameCount,
  deleteFfmpegExportJob,
  EXPORT_FFMPEG_CRF,
  EXPORT_FPS,
  EXPORT_HEIGHT,
  EXPORT_WIDTH,
  exportFilmToMp4,
  Mp4CapabilityCheck,
  Mp4EncoderMode,
  Mp4ExportProgress,
  Mp4ExportResult,
} from '../three/film/mp4Exporter';
import { DEFAULT_SCORE_MODE, type FilmScoreMode } from '../audio/synthwaveScoreTimeline';
import { getMaxBuiltEndSec } from '../three/film/shotDirector';
import {
  DEFAULT_CUT_VERSION,
  type FilmCutVersion,
  formatSecondsClock,
} from '../data/shotList';

export interface ExportMp4ModalProps {
  open: boolean;
  brightnessPct: number;
  audioVolume: number;
  isMuted: boolean;
  scoreMode?: FilmScoreMode;
  cutVersion?: FilmCutVersion;
  onClose: () => void;
}

type ModalStatus = 'checking' | 'ready' | 'unsupported' | 'exporting' | 'complete' | 'error';

function formatBytesMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs.toString().padStart(2, '0')}s` : `${secs}s`;
}

function formatTimecodeTenths(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

function triggerDownload(url: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function ExportMp4Modal({
  open,
  brightnessPct,
  audioVolume,
  isMuted,
  scoreMode = DEFAULT_SCORE_MODE,
  cutVersion = DEFAULT_CUT_VERSION,
  onClose,
}: ExportMp4ModalProps) {
  const [status, setStatus] = useState<ModalStatus>('checking');
  const [capability, setCapability] = useState<Mp4CapabilityCheck | null>(null);
  const [encoderMode, setEncoderMode] = useState<Mp4EncoderMode>('ffmpeg-crf');
  const [selectedCutVersion, setSelectedCutVersion] = useState<FilmCutVersion>(cutVersion);
  const [progress, setProgress] = useState<Mp4ExportProgress | null>(null);
  const [result, setResult] = useState<Mp4ExportResult | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelledNotice, setCancelledNotice] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const serverJobIdRef = useRef<string | null>(null);

  const totalDurationSec = getMaxBuiltEndSec(selectedCutVersion);
  const totalFrames = computeExportFrameCount(totalDurationSec, EXPORT_FPS);
  const effectiveAudioVolume = isMuted || audioVolume <= 0.02 ? 0.78 : audioVolume;
  const formattedTotalDuration = Number.isInteger(totalDurationSec)
    ? formatSecondsClock(totalDurationSec)
    : formatTimecodeTenths(totalDurationSec);

  const cleanupExportArtifacts = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (serverJobIdRef.current) {
      void deleteFfmpegExportJob(serverJobIdRef.current);
      serverJobIdRef.current = null;
    }
    setDownloadUrl(null);
  };

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setSelectedCutVersion(cutVersion);
    setCancelledNotice(false);
    setErrorMsg(null);
    setProgress(null);
    setResult(null);
    setStatus('checking');

    void checkMp4ExportSupport().then((cap) => {
      if (cancelled) return;
      setCapability(cap);
      if (cap.ffmpegAvailable) {
        setEncoderMode('ffmpeg-crf');
      } else if (cap.webcodecsAvailable) {
        setEncoderMode('webcodecs-vbr');
      }
      setStatus(cap.supported ? 'ready' : 'unsupported');
    });

    return () => {
      cancelled = true;
    };
  }, [open]);

  // Dispose active exports, Blob URLs, and server job artifacts when modal closes or unmounts
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort(new DOMException('Export cancelled by user.', 'AbortError'));
      abortRef.current = null;
      cleanupExportArtifacts();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort(new DOMException('Export cancelled by user.', 'AbortError'));
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (serverJobIdRef.current) {
        void deleteFfmpegExportJob(serverJobIdRef.current);
        serverJobIdRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const handleStartExport = async () => {
    cleanupExportArtifacts();

    const controller = new AbortController();
    abortRef.current = controller;
    setCancelledNotice(false);
    setErrorMsg(null);
    setResult(null);
    setStatus('exporting');
    setProgress({
      phase: 'preparing',
      currentFrame: 0,
      totalFrames,
      timeSec: 0,
      totalDurationSec,
      shotCode: '0a',
      shotTitle:
        encoderMode === 'ffmpeg-crf'
          ? `Initializing FFmpeg x264 CRF ${EXPORT_FFMPEG_CRF} Stage`
          : 'Initializing 2520×1080 Stage',
      percent: 1,
      elapsedMs: 0,
    });

    try {
      const exported = await exportFilmToMp4({
        brightnessPct,
        audioVolume: effectiveAudioVolume,
        scoreMode,
        cutVersion: selectedCutVersion,
        encoderMode,
        crf: EXPORT_FFMPEG_CRF,
        signal: controller.signal,
        onProgress: (next) => setProgress(next),
      });

      let targetUrl = exported.serverDownloadUrl ?? null;
      if (exported.blob) {
        targetUrl = URL.createObjectURL(exported.blob);
        objectUrlRef.current = targetUrl;
      }
      if (exported.serverJobId) {
        serverJobIdRef.current = exported.serverJobId;
      }

      if (!targetUrl) {
        throw new Error('Export completed without a valid download target.');
      }

      setDownloadUrl(targetUrl);
      setResult(exported);
      setStatus('complete');
      triggerDownload(targetUrl, exported.filename);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setCancelledNotice(true);
        setStatus('ready');
        setProgress(null);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'An unexpected error occurred during MP4 export.',
        );
        setStatus('error');
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    abortRef.current?.abort(new DOMException('Export cancelled by user.', 'AbortError'));
  };

  const handleClose = () => {
    if (status === 'exporting') {
      abortRef.current?.abort(new DOMException('Export cancelled by user.', 'AbortError'));
    }
    onClose();
  };

  const etaMs =
    progress && progress.phase === 'video' && progress.currentFrame > 8
      ? (progress.elapsedMs / progress.currentFrame) *
        Math.max(0, progress.totalFrames - progress.currentFrame)
      : null;

  const activeVideoLabel =
    encoderMode === 'ffmpeg-crf'
      ? capability?.ffmpegCodecLabel ?? `FFmpeg x264 CRF ${EXPORT_FFMPEG_CRF}`
      : capability?.webcodecsCodecLabel ?? 'H.264 High L5.1';
  const activeAudioLabel =
    encoderMode === 'ffmpeg-crf'
      ? capability?.ffmpegAudioLabel ?? 'AAC-LC 192k'
      : capability?.webcodecsAudioLabel ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-mp4-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-[#0b0d10] p-6 text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="export-mp4-title"
              className="font-display text-lg font-semibold tracking-tight text-zinc-100"
            >
              Export 1080p MP4
            </h2>
            <p className="mt-1 font-mono tabular-nums text-xs text-zinc-400">
              {EXPORT_WIDTH}×{EXPORT_HEIGHT} <span aria-hidden="true">·</span> {EXPORT_FPS} fps{' '}
              <span aria-hidden="true">·</span> {formattedTotalDuration}{' '}
              <span aria-hidden="true">·</span> {activeVideoLabel}
              {activeAudioLabel ? ` / ${activeAudioLabel}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close export dialog"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Cut Version Selector */}
        {capability?.supported && (status === 'ready' || status === 'error') && (
          <div className="mt-4">
            <div className="mb-1.5 text-[11px] font-medium text-zinc-400">Film Edit Version</div>
            <div
              role="group"
              aria-label="Export cut version"
              className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-800 bg-[#050505] p-1"
            >
              <button
                type="button"
                onClick={() => setSelectedCutVersion('original')}
                aria-pressed={selectedCutVersion === 'original'}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCutVersion === 'original'
                    ? 'bg-[#2dd4bf] text-[#050505]'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Original Cut (2:17)
              </button>
              <button
                type="button"
                onClick={() => setSelectedCutVersion('beat-timed')}
                aria-pressed={selectedCutVersion === 'beat-timed'}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCutVersion === 'beat-timed'
                    ? 'bg-[#2dd4bf] text-[#050505]'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Beat-Timed Cut (2:16.5)
              </button>
            </div>
          </div>
        )}

        {/* Encoder Mode Selector */}
        {capability?.supported && (status === 'ready' || status === 'error') && (
          <div className="mt-3">
            <div className="mb-1.5 text-[11px] font-medium text-zinc-400">H.264 Encoder</div>
            <div
              role="group"
              aria-label="MP4 encoder mode"
              className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-800 bg-[#050505] p-1"
            >
              <button
                type="button"
                disabled={!capability.ffmpegAvailable}
                onClick={() => setEncoderMode('ffmpeg-crf')}
                aria-pressed={encoderMode === 'ffmpeg-crf'}
                title={
                  capability.ffmpegAvailable
                    ? 'True libx264 CRF 18 with dark-scene adaptive quantization'
                    : capability.ffmpegReason ?? 'FFmpeg backend unavailable'
                }
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  !capability.ffmpegAvailable
                    ? 'text-zinc-600 cursor-not-allowed'
                    : encoderMode === 'ffmpeg-crf'
                      ? 'bg-[#2dd4bf] text-[#050505] cursor-pointer'
                      : 'text-zinc-300 hover:text-white cursor-pointer'
                }`}
              >
                FFmpeg x264 · CRF {EXPORT_FFMPEG_CRF}
              </button>
              <button
                type="button"
                disabled={!capability.webcodecsAvailable}
                onClick={() => setEncoderMode('webcodecs-vbr')}
                aria-pressed={encoderMode === 'webcodecs-vbr'}
                title={
                  capability.webcodecsAvailable
                    ? 'Browser WebCodecs variable bitrate H.264 fallback'
                    : capability.webcodecsReason ?? 'WebCodecs unavailable'
                }
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  !capability.webcodecsAvailable
                    ? 'text-zinc-600 cursor-not-allowed'
                    : encoderMode === 'webcodecs-vbr'
                      ? 'bg-[#2dd4bf] text-[#050505] cursor-pointer'
                      : 'text-zinc-300 hover:text-white cursor-pointer'
                }`}
              >
                WebCodecs · 18 Mbps VBR
              </button>
            </div>
          </div>
        )}

        {/* Render Specs Strip */}
        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-zinc-800 bg-zinc-800">
          <div className="bg-[#07090c] px-4 py-3">
            <div className="text-[11px] text-zinc-400">Scene Brightness</div>
            <div className="mt-0.5 font-mono tabular-nums text-sm font-medium text-zinc-100">
              {brightnessPct}%
            </div>
          </div>
          <div className="bg-[#07090c] px-4 py-3">
            <div className="text-[11px] text-zinc-400">Soundtrack &amp; Foley</div>
            <div className="mt-0.5 font-mono tabular-nums text-sm font-medium text-zinc-100">
              {scoreMode === 'dynamic'
                ? 'Dynamic (Click Switch)'
                : scoreMode === 'somber-dark'
                  ? 'Somber Dark'
                  : scoreMode === 'synthwave'
                    ? 'Katana Synthwave'
                    : 'FX Only'}{' '}
              {Math.round(effectiveAudioVolume * 100)}%
            </div>
          </div>
          <div className="bg-[#07090c] px-4 py-3">
            <div className="text-[11px] text-zinc-400">Rate Control</div>
            <div className="mt-0.5 text-sm font-medium text-zinc-100">
              {encoderMode === 'ffmpeg-crf'
                ? `CRF ${EXPORT_FFMPEG_CRF} · Dark AQ`
                : '18 Mbps VBR'}
            </div>
          </div>
          <div className="bg-[#07090c] px-4 py-3">
            <div className="text-[11px] text-zinc-400">Timeline Frames</div>
            <div className="mt-0.5 font-mono tabular-nums text-sm font-medium text-zinc-100">
              {totalFrames.toLocaleString()} frames
            </div>
          </div>
        </div>

        {/* Status Body */}
        {status === 'checking' && (
          <p className="mt-5 text-xs text-zinc-400">
            Checking FFmpeg x264 and WebCodecs MP4 encoder availability...
          </p>
        )}

        {status === 'ready' && (
          <div className="mt-5 space-y-2 text-xs text-zinc-400 leading-relaxed">
            <p>
              {encoderMode === 'ffmpeg-crf'
                ? `Streams lossless 2520×1080 PNG frames with subtle 180° cinema motion blur and error-diffused BT.709 conversion into x264 CRF ${EXPORT_FFMPEG_CRF} (dark-scene adaptive quantization), muxed with the ${formattedTotalDuration} stereo soundtrack.`
                : `Renders every frame offline at native 21:9 (${EXPORT_WIDTH}×${EXPORT_HEIGHT}) with subtle 180° cinema motion blur and zero dropped frames, baking in the full ${formattedTotalDuration} stereo soundtrack.`}
            </p>
            {cancelledNotice && (
              <p className="text-amber-300">
                Previous export cancelled. No partial file was saved.
              </p>
            )}
          </div>
        )}

        {status === 'unsupported' && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-red-900/60 bg-red-950/30 p-3.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-red-100">MP4 Encoder Unavailable</p>
              <p className="mt-1 text-red-200/80 leading-relaxed">
                {capability?.reason ?? 'Neither FFmpeg x264 nor WebCodecs H.264 is available.'}{' '}
                Verify the server backend is running or try recent Chrome, Edge, or Safari.
              </p>
            </div>
          </div>
        )}

        {status === 'exporting' && progress && (
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="truncate font-medium text-zinc-200">
                {progress.phase === 'audio'
                  ? 'Synthesizing 2:17 soundtrack...'
                  : progress.phase === 'muxing'
                    ? encoderMode === 'ffmpeg-crf'
                      ? `Finalizing x264 CRF ${EXPORT_FFMPEG_CRF} MP4...`
                      : 'Finalizing MP4 container...'
                    : progress.phase === 'preparing'
                      ? 'Preparing 2520×1080 WebGL stage...'
                      : `Shot ${progress.shotCode} · ${progress.shotTitle}`}
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#2dd4bf] shrink-0">
                {progress.percent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              className="h-2 w-full overflow-hidden rounded-full bg-zinc-800"
            >
              <div
                style={{ width: `${progress.percent}%` }}
                className="h-full bg-[#2dd4bf] transition-all duration-150"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums text-[11px] text-zinc-400">
              <span>
                Frame {progress.currentFrame.toLocaleString()} /{' '}
                {progress.totalFrames.toLocaleString()}
              </span>
              <span>
                {formatTimecodeTenths(progress.timeSec)} /{' '}
                {Number.isInteger(progress.totalDurationSec)
                  ? formatSecondsClock(progress.totalDurationSec)
                  : formatTimecodeTenths(progress.totalDurationSec)}
              </span>
              <span>
                {etaMs !== null ? `~${formatDurationMs(etaMs)} left` : formatDurationMs(progress.elapsedMs)}
              </span>
            </div>
          </div>
        )}

        {status === 'complete' && result && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-teal-800/60 bg-teal-950/25 p-3.5 text-xs text-zinc-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2dd4bf]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-zinc-100">
                MP4 Export Complete ({result.videoCodecLabel})
              </p>
              <p className="mt-1 font-mono tabular-nums text-zinc-400">
                {result.filename} <span aria-hidden="true">·</span> {formatBytesMb(result.sizeBytes)}{' '}
                <span aria-hidden="true">·</span> rendered in {formatDurationMs(result.elapsedMs)}
              </p>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-red-900/60 bg-red-950/30 p-3.5 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-red-100">Export Failed</p>
              <p className="mt-1 text-red-200/80 leading-relaxed">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex items-center justify-end gap-3">
          {status === 'exporting' ? (
            <button
              type="button"
              onClick={handleCancelExport}
              className="rounded-lg border border-zinc-700 bg-[#12151a] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel Export
            </button>
          ) : status === 'complete' && result && downloadUrl ? (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-zinc-800 bg-[#12151a] px-4 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => triggerDownload(downloadUrl, result.filename)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download MP4 Again
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-zinc-800 bg-[#12151a] px-4 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Close
              </button>
              {(status === 'ready' || status === 'error') && (
                <button
                  type="button"
                  onClick={() => void handleStartExport()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  {status === 'error'
                    ? 'Retry Export'
                    : encoderMode === 'ffmpeg-crf'
                      ? `Start CRF ${EXPORT_FFMPEG_CRF} Export`
                      : 'Start 1080p Export'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
