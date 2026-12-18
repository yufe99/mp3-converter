/* The MP3 encoder, running off the page's main thread.
 *
 * It is a classic worker so every current browser can load it. The LAME
 * encoder (LGPL-3.0, public/vendor/lame.iife.js) is imported here and
 * nowhere else, so the visitor's page never carries the encoder itself.
 *
 * Messages in:  {type:"start", sampleRate, channels, kbps, total}
 *               {type:"chunk", left: Float32Array, right?: Float32Array}
 *               {type:"end"}
 * Messages out: {type:"progress", percent}
 *               {type:"done", bytes: Uint8Array}
 *               {type:"error", message}
 */
/* eslint-disable no-undef */
importScripts("/vendor/lame.iife.js");

function lameEncoder() {
  if (typeof self.Mp3Encoder === "function") return self.Mp3Encoder;
  if (self.lamejs && typeof self.lamejs.Mp3Encoder === "function") return self.lamejs.Mp3Encoder;
  if (self.lame && typeof self.lame.Mp3Encoder === "function") return self.lame.Mp3Encoder;
  return null;
}

function toInt16(input) {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    let s = input[i];
    if (s > 1) s = 1;
    else if (s < -1) s = -1;
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

let encoder = null;
let channels = 2;
let total = 0;
let done = 0;
let frames = 0;
let parts = [];
let lastPercent = -1;
let sampleRate = 44100;

self.onmessage = function (event) {
  const message = event.data || {};
  try {
    if (message.type === "start") {
      const Mp3Encoder = lameEncoder();
      if (!Mp3Encoder) throw new Error("encoder missing");
      channels = message.channels === 1 ? 1 : 2;
      sampleRate = message.sampleRate || 44100;
      encoder = new Mp3Encoder(channels, sampleRate, message.kbps);
      total = message.total || 1;
      done = 0;
      frames = 0;
      parts = [];
      lastPercent = -1;
      self.postMessage({ type: "progress", percent: 0 });
      return;
    }

    if (message.type === "chunk") {
      if (!encoder) throw new Error("encoder not started");
      const left = toInt16(message.left);
      const right = channels > 1 && message.right ? toInt16(message.right) : undefined;
      // LAME encodes one 1152-sample frame per call. Handing it the whole
      // array at once overflows the encoder's internal bitstream buffer and
      // it silently drops audio, so feed it one frame at a time.
      const frameSize = 1152;
      const length = left.length;
      for (let offset = 0; offset < length; offset += frameSize) {
        const end = Math.min(length, offset + frameSize);
        const frame = encoder.encodeBuffer(
          left.subarray(offset, end),
          right ? right.subarray(offset, end) : undefined,
        );
        if (frame && frame.length) {
          frames += 1;
          parts.push(new Uint8Array(frame));
        }
      }
      done += message.left.length;
      const percent = Math.min(99, Math.round((done / total) * 100));
      if (percent !== lastPercent) {
        lastPercent = percent;
        self.postMessage({ type: "progress", percent });
      }
      return;
    }

    if (message.type === "end") {
      if (!encoder) throw new Error("encoder not started");
      const tail = encoder.flush();
      if (tail && tail.length) parts.push(new Uint8Array(tail));
      let size = 0;
      for (let i = 0; i < parts.length; i += 1) size += parts[i].length;
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (let i = 0; i < parts.length; i += 1) {
        bytes.set(parts[i], offset);
        offset += parts[i].length;
      }
      parts = [];
      const expectedFrames = Math.ceil(total / 1152);
      if (frames < expectedFrames - 2) {
        self.postMessage({ type: "error", message: "incomplete encode" });
        return;
      }
      self.postMessage(
        {
          type: "done",
          bytes: bytes,
          frames: frames,
          expectedFrames: expectedFrames,
          sampleRate: sampleRate,
        },
        [bytes.buffer],
      );
      return;
    }
  } catch (error) {
    self.postMessage({ type: "error", message: String((error && error.message) || error) });
  }
};
