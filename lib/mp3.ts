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
  sampleRate: number;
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

export type EncodedMp3 = {
  bytes: Uint8Array<ArrayBuffer>;
  /** How many source samples the encoder was handed. */
  samples: number;
  /** Sample rate measured from the produced MP3's frame headers. */
  sampleRate: number;
  /** Seconds of audio the produced MP3 actually holds, from its frames. */
  duration: number;
  /** Channel count read from the produced MP3's frame headers. */
  channels: number;
  /** Audio frames counted in the produced MP3. */
  frames: number;
  /** Bitrate in kbps read from the produced MP3's frame headers (0 when unknown). */
  bitrate: number;
};

const MPEG1_BITRATES = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MPEG2_BITRATES = [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const MPEG1_RATES = [44100, 48000, 32000];
const MPEG2_RATES = [22050, 24000, 16000];
const MPEG25_RATES = [11025, 12000, 8000];

export type Mp3FrameInfo = {
  /** Audio frames counted in the file (a leading Xing/Info frame is not counted). */
  frames: number;
  sampleRate: number;
  channels: number;
  /** Bitrate in kbps read from the frame headers (0 when unknown). */
  bitrate: number;
};

/** Count the audio frames in an MP3 and read its sample rate and channel
 * count from the frame headers, walking frame by frame from the first sync.
 * Returns frames 0 when the bytes hold no valid MPEG audio frame. */
export function parseMp3Frames(bytes: Uint8Array): Mp3FrameInfo {
  let frames = 0;
  let sampleRate = 0;
  let channels = 0;
  let bitrateKbps = 0;
  let first = true;
  let position = 0;
  const length = bytes.length;
  while (position + 4 <= length) {
    if (bytes[position] !== 0xff || (bytes[position + 1] & 0xe0) !== 0xe0) {
      position += 1;
      continue;
    }
    const header =
      (bytes[position] << 24) |
      (bytes[position + 1] << 16) |
      (bytes[position + 2] << 8) |
      bytes[position + 3];
    const version = (header >> 19) & 0x3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5, 1 = reserved
    const layer = (header >> 17) & 0x3; // 3 = Layer I, 2 = Layer II, 1 = Layer III, 0 = reserved
    const bitrateIndex = (header >> 12) & 0xf;
    const rateIndex = (header >> 10) & 0x3;
    const padding = (header >> 9) & 0x1;
    const channelMode = (header >> 6) & 0x3;
    if (version === 1 || layer === 0 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) {
      position += 1;
      continue;
    }
    const rateTable = version === 3 ? MPEG1_RATES : version === 2 ? MPEG2_RATES : MPEG25_RATES;
    const rate = rateTable[rateIndex];
    const bitrate =
      layer === 3
        ? (version === 3 ? MPEG1_BITRATES : MPEG2_BITRATES)[bitrateIndex - 1]
        : MPEG1_BITRATES[bitrateIndex - 1];
    const frameLength =
      layer === 1
        ? Math.floor((12 * bitrate * 1000) / rate + padding) * 4
        : Math.floor(((layer === 3 && version !== 3 ? 72 : 144) * bitrate * 1000) / rate) + padding;
    if (frameLength <= 0 || position + frameLength > length) {
      position += 1;
      continue;
    }
    if (first) {
      first = false;
      // A leading Xing/Info (or LAME-tagged) frame carries encoder metadata,
      // not audio, so it must not count toward the duration. Its tag sits
      // after the header and the side-info block.
      const sideInfo = layer === 3 ? (version === 3 ? (channelMode === 3 ? 17 : 32) : channelMode === 3 ? 9 : 17) : 0;
      const tag = position + 4 + sideInfo;
      if (tag + 4 <= length) {
        const tagText = String.fromCharCode(bytes[tag], bytes[tag + 1], bytes[tag + 2], bytes[tag + 3]);
        if (tagText === "Xing" || tagText === "Info") {
          position += frameLength;
          continue;
        }
      }
    }
    frames += 1;
    sampleRate = rate;
    channels = channelMode === 3 ? 1 : 2;
    bitrateKbps = bitrate;
    position += frameLength;
  }
  return { frames, sampleRate, channels, bitrate: bitrateKbps };
}

/** Build the MP3 in the worker and hand back its bytes. */
export function encodeToMp3(
  pcm: Pcm,
  options: EncodeOptions,
  onProgress: (percent: number) => void,
): Promise<EncodedMp3> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker("/worker/mp3-worker.js");
    } catch {
      reject(new Error("worker_unavailable"));
      return;
    }

    // The presets are written in kHz; the encoder works in Hz.
    const targetRate = Math.round(options.sampleRate);
    const left = resample(pcm.left, pcm.sampleRate, targetRate);
    const right = pcm.right ? resample(pcm.right, pcm.sampleRate, targetRate) : null;
    const channels = right ? 2 : 1;
    // Small enough that the progress bar moves while a long file encodes.
    const chunkSize = 1152 * 50;
    const total = left.length;

    worker.onmessage = (event: MessageEvent) => {
      const message = event.data as {
        type: string;
        percent?: number;
        bytes?: Uint8Array<ArrayBuffer>;
        samples?: number;
        sampleRate?: number;
        message?: string;
      };
      if (message.type === "progress") onProgress(message.percent ?? 0);
      else if (message.type === "done" && message.bytes) {
        worker.terminate();
        // Every figure a visitor sees must be measured from the MP3 that was
        // produced, never from the source. Count the frames the encoder wrote
        // and read the rate and channel mode from their headers.
        const parsed = parseMp3Frames(message.bytes);
        if (parsed.frames === 0) {
          reject(new Error("encode_failed"));
          return;
        }
        resolve({
          bytes: message.bytes,
          samples: total,
          sampleRate: parsed.sampleRate,
          duration: (parsed.frames * 1152) / parsed.sampleRate,
          channels: parsed.channels,
          frames: parsed.frames,
          bitrate: parsed.bitrate,
        });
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
