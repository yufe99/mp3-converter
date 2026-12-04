// Type declarations for the vendored LAME encoder (LGPL-3.0, see
// lame.LICENSE.txt). The file is the package's ES module build; the site
// keeps its own copy so the encoder ships with the source and needs no
// network fetch at run time.

export declare class Mp3Encoder {
  constructor(channels: number, sampleRate: number, kbps: number);
  encodeBuffer(left: Int16Array, right?: Int16Array): Int8Array;
  flush(): Int8Array;
}

export declare class WavHeader {
  readHeader(buffer: ArrayBuffer | Uint8Array): void;
  dataLen: number;
  dataOffset: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
}

declare const lame: {
  Mp3Encoder: typeof Mp3Encoder;
  WavHeader: typeof WavHeader;
};

export default lame;
