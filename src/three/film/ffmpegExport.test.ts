import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import {
  appendAudioChunk,
  appendFrameBatch,
  buildFfmpegArgs,
  cancelExportJob,
  checkFfmpegCapabilities,
  createExportJob,
  DEFAULT_X264_CRF,
  finishExportJob,
} from '../../../server/ffmpegExportService';
import { encodePcmChannelsToWav, EXPORT_FFMPEG_CRF } from './mp4Exporter';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, Buffer.from(data), crcBuf]);
}

function createSolidRgbPng(width: number, height: number, r: number, g: number, b: number): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const idatData = deflateSync(raw);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idatData),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

test('WAV encoder writes valid 48kHz stereo 16-bit RIFF/WAVE bytes', () => {
  const sampleRate = 48000;
  const frames = 2400; // 50ms
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.5;
    right[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5;
  }

  const wav = encodePcmChannelsToWav([left, right], sampleRate);
  assert.equal(wav.byteLength, 44 + frames * 4);
  assert.equal(Buffer.from(wav.subarray(0, 4)).toString('ascii'), 'RIFF');
  assert.equal(Buffer.from(wav.subarray(8, 12)).toString('ascii'), 'WAVE');
  assert.equal(Buffer.from(wav.subarray(12, 16)).toString('ascii'), 'fmt ');
  assert.equal(Buffer.from(wav.subarray(36, 40)).toString('ascii'), 'data');

  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  assert.equal(view.getUint16(20, true), 1); // PCM
  assert.equal(view.getUint16(22, true), 2); // Stereo
  assert.equal(view.getUint32(24, true), sampleRate);
  assert.equal(view.getUint16(34, true), 16); // 16-bit
  assert.equal(view.getUint32(40, true), frames * 4);
});

test('FFmpeg x264 CRF pipeline configures CRF 18, aq-mode 3, BT.709 dithering, and produces valid MP4', async () => {
  assert.equal(EXPORT_FFMPEG_CRF, 18);
  assert.equal(DEFAULT_X264_CRF, 18);

  const args = buildFfmpegArgs({
    fps: 24,
    crf: 18,
    audioPath: '/tmp/audio.wav',
    outputPath: '/tmp/out.mp4',
  });
  assert.ok(args.includes('libx264'));
  assert.ok(args.includes('18'));
  assert.ok(args.includes('-aq-mode'));
  assert.ok(args.includes('3'));
  assert.ok(args.includes('bt709'));
  assert.ok(args.includes('+faststart'));

  const cap = await checkFfmpegCapabilities(true);
  assert.equal(cap.available, true);
  assert.equal(cap.hasLibx264, true);
  assert.equal(cap.hasAac, true);

  const { jobId, crf } = await createExportJob({
    width: 320,
    height: 180,
    fps: 24,
    crf: 18,
    hasAudio: true,
    filename: '../subway-call-beat-timed-2520x1080-24fps-crf18.mp4',
  });
  assert.equal(crf, 18);

  try {
    const sampleRate = 48000;
    const audioFrames = 24000; // 0.5s
    const silent = new Float32Array(audioFrames);
    const wav = encodePcmChannelsToWav([silent, silent], sampleRate);
    await appendAudioChunk(jobId, Buffer.from(wav), true);

    const framesBatch = Buffer.concat(
      Array.from({ length: 12 }, (_, idx) => createSolidRgbPng(320, 180, 10 + idx, 14 + idx, 22 + idx)),
    );
    const batchAck = await appendFrameBatch(jobId, framesBatch, 12);
    assert.equal(batchAck.framesReceived, 12);

    const finished = await finishExportJob(jobId);
    assert.equal(finished.framesReceived, 12);
    assert.equal(finished.filename, 'subway-call-beat-timed-2520x1080-24fps-crf18.mp4');
    assert.equal(finished.videoCodecLabel, 'FFmpeg x264 CRF 18');
    assert.equal(finished.audioCodecLabel, 'AAC-LC 192k');
    assert.ok(finished.sizeBytes > 1000, `Expected non-empty MP4 output, got ${finished.sizeBytes} bytes`);

  } finally {
    await cancelExportJob(jobId);
  }
});
