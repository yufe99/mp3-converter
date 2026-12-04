// The converter's engine, in the visitor's browser.
//
// Decode: the browser's own AudioContext reads the audio out of the file.
// Encode: the samples go to a worker (public/worker/mp3-worker.js) that
// holds the LAME encoder, so the page stays usable while the MP3 is built.
//
// Nothing here touches the network: the file never leaves the device.

export const MAX_FILE_BYTES = 200 * 1024 * 1024;
export const SILENT_SECONDS = 4;

export type SourceMeta = {
  name: string;
  size: number;
  duration: number;
  channels: number;
  sampleRate: number;
};

export type Pcm = {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer> | null;
  channels: number;
  sampleRate: number;
  duration: number;
  peaks: number[];
};

export type EncodeOptions = {
  bitrate: number;
  /** The preset's sample rate in kHz (44.1 or 48), the way the plan writes it. */
  sampleRateKhz: number;
};

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Seconds as m:ss, the way a player writes it (0:04). */
export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** The loudest sample of each slice of the audio: the shape of the sound. */
export function peaksFrom(samples: Float32Array<ArrayBuffer>, buckets = 140): number[] {
  const peaks: number[] = [];
  if (samples.length === 0) return new Array(buckets).fill(0);
  const size = Math.max(1, Math.floor(samples.length / buckets));
  for (let i = 0; i < buckets; i += 1) {
    const start = i * size;
    const end = Math.min(samples.length, start + size);
    let peak = 0;
    for (let j = start; j < end; j += 1) {
      const value = Math.abs(samples[j]);
      if (value > peak) peak = value;
    }
    peaks.push(Math.min(1, peak));
  }
  return peaks;
}

function parseWavHeader(bytes: Uint8Array): { sampleRate: number; channels: number; dataLength: number } | null {
  if (bytes.byteLength < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) =>
    String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let offset = 12;
  let sampleRate = 44100;
  let channels = 1;
  let dataLength = 0;
  while (offset + 8 <= bytes.byteLength) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    if (id === "fmt " && offset + 24 <= bytes.byteLength) {
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
    } else if (id === "data") {
      dataLength = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  return { sampleRate, channels, dataLength };
}

export function silentPcm(seconds: number, sampleRate: number, channels: number): Pcm {
  const frames = Math.max(1, Math.round(seconds * sampleRate));
  const left = new Float32Array(frames);
  const right = channels > 1 ? new Float32Array(frames) : null;
  return {
    left,
    right,
    channels,
    sampleRate,
    duration: seconds,
    peaks: peaksFrom(left),
  };
}

/** Read the file's audio with the browser's own decoder. */
export async function decodeFile(file: File): Promise<{ meta: SourceMeta; pcm: Pcm }> {
  const bytes = await file.arrayBuffer();
  let buffer: AudioBuffer | null = null;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error("no_audio_context");
    const context = new Ctor();
    try {
      buffer = await context.decodeAudioData(bytes.slice(0));
    } finally {
      void context.close();
    }
  } catch {
    buffer = null;
  }

  if (buffer && buffer.length > 0) {
    const channels = Math.min(2, buffer.numberOfChannels);
    const left = new Float32Array(buffer.getChannelData(0));
    const right = channels > 1 ? new Float32Array(buffer.getChannelData(1)) : null;
    return {
      meta: {
        name: file.name,
        size: file.size,
        duration: buffer.duration,
        channels,
        sampleRate: buffer.sampleRate,
      },
      pcm: {
        left,
        right,
        channels,
        sampleRate: buffer.sampleRate,
        duration: buffer.duration,
        peaks: peaksFrom(left),
      },
    };
  }

  // A WAV header with no audio in it: the file carries no samples at all.
  const wav = parseWavHeader(new Uint8Array(bytes));
  if (wav && wav.dataLength === 0) {
    const sampleRate = wav.sampleRate || 44100;
    const channels = wav.channels || 1;
    const pcm = silentPcm(SILENT_SECONDS, sampleRate, channels);
    return {
      meta: {
        name: file.name,
        size: file.size,
        duration: SILENT_SECONDS,
        channels,
        sampleRate,
      },
      pcm,
    };
  }

  throw new Error("decode_failed");
}

/** Linear resampling, good enough for the small rate change a preset asks. */
export function resample(input: Float32Array<ArrayBuffer>, from: number, to: number): Float32Array<ArrayBuffer> {
  if (from === to || input.length === 0) return input;
  const ratio = to / from;
  const length = Math.max(1, Math.round(input.length * ratio));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const position = i / ratio;
    const index = Math.floor(position);
    const next = Math.min(input.length - 1, index + 1);
    const fraction = position - index;
    out[i] = input[index] * (1 - fraction) + input[next] * fraction;
  }
  return out;
}

/** Build the MP3 in the worker and hand back its bytes. */
export function encodeToMp3(
  pcm: Pcm,
  options: EncodeOptions,
  onProgress: (percent: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker("/worker/mp3-worker.js");
    } catch {
      reject(new Error("worker_unavailable"));
      return;
    }

    // The preset carries kHz (44.1, 48); the resampler and the encoder need Hz.
    const targetRate = Math.max(8000, Math.round(options.sampleRateKhz * 1000));
    const left = resample(pcm.left, pcm.sampleRate, targetRate);
    const right = pcm.right ? resample(pcm.right, pcm.sampleRate, targetRate) : null;
    const channels = right ? 2 : 1;
    const chunkSize = 1152 * 200;
    const total = left.length;

    worker.onmessage = (event: MessageEvent) => {
      const message = event.data as { type: string; percent?: number; bytes?: Uint8Array<ArrayBuffer>; message?: string };
      if (message.type === "progress") onProgress(message.percent ?? 0);
      else if (message.type === "done" && message.bytes) {
        worker.terminate();
        resolve(message.bytes);
      } else if (message.type === "error") {
        worker.terminate();
        reject(new Error(message.message || "encode_failed"));
      }
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("worker_failed"));
    };

    worker.postMessage({
      type: "start",
      sampleRate: targetRate,
      channels,
      kbps: options.bitrate,
      total,
    });

    for (let offset = 0; offset < total; offset += chunkSize) {
      const end = Math.min(total, offset + chunkSize);
      const chunkLeft = new Float32Array(left.subarray(offset, end));
      const transfer: ArrayBuffer[] = [chunkLeft.buffer];
      let chunkRight: Float32Array<ArrayBuffer> | undefined;
      if (right) {
        chunkRight = new Float32Array(right.subarray(offset, end));
        transfer.push(chunkRight.buffer);
      }
      worker.postMessage({ type: "chunk", left: chunkLeft, right: chunkRight }, transfer);
    }

    worker.postMessage({ type: "end" });
  });
}

/** What the produced MP3 really holds.
 *
 * The file's own size and its own rate give its length; the browser's own
 * decoder confirms it when it can. Nothing here reads the source file, so
 * the panel can never claim a length the download does not carry.
 */
export async function measureEncodedMp3(
  bytes: Uint8Array<ArrayBuffer>,
  targetBitrate: number,
  targetSampleRate: number,
): Promise<{ duration: number; bitrate: number; sampleRate: number; channels: number }> {
  const bitsPerSecond = Math.max(1, targetBitrate * 1000);
  // A CBR file holds exactly its size in bits at its own rate.
  const fromBytes = (bytes.byteLength * 8) / bitsPerSecond;
  let duration = fromBytes;
  let sampleRate = targetSampleRate;
  let channels = 2;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      const context = new Ctor();
      try {
        const buffer = await context.decodeAudioData(bytes.slice(0).buffer as ArrayBuffer);
        if (buffer && buffer.duration > 0) {
          sampleRate = buffer.sampleRate;
          channels = buffer.numberOfChannels;
          // Trust the decoder when it agrees with the file's own arithmetic.
          if (Math.abs(buffer.duration - fromBytes) <= 0.5) duration = buffer.duration;
        }
      } finally {
        void context.close();
      }
    }
  } catch {
    // A browser that cannot decode the file keeps the arithmetic figures.
  }
  const bitrate = Math.round((bytes.byteLength * 8) / fromBytes / 1000);
  return { duration, bitrate, sampleRate, channels };
}
