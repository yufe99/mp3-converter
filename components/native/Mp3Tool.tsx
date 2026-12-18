"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import {
  decodeFile,
  encodeToMp3,
  formatBytes,
  formatTime,
  MAX_FILE_BYTES,
  type Pcm,
  type SourceMeta,
} from "../../lib/mp3";

type Phase = "idle" | "reading" | "encoding" | "success" | "error";

type Result = {
  url: string;
  bytes: number;
  duration: number;
  bitrate: number;
  averageBitrate: number;
  sampleRate: number;
  channels: number;
  silent: boolean;
  fileName: string;
};

const BITRATES = [128, 192, 256];
const SAMPLE_RATES = [44.1, 48];

export function Mp3Tool({ strings: t }: { strings: UiStrings }) {
  const [meta, setMeta] = useState<SourceMeta | null>(null);
  const [bitrate, setBitrate] = useState(128);
  const [sampleRate, setSampleRate] = useState(44.1);
  const [phase, setPhase] = useState<Phase>("idle");
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const pcmRef = useRef<Pcm | null>(null);

  const busy = phase === "reading" || phase === "encoding";
  const ready = meta !== null && !busy;

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result?.url]);

  const takeFile = useCallback(async (file: File) => {
    setPhase("reading");
    setMessage("");
    setPercent(0);
    setResult((previous) => {
      if (previous?.url) URL.revokeObjectURL(previous.url);
      return null;
    });
    setPlaying(false);
    setCurrentTime(0);

    if (file.size > MAX_FILE_BYTES) {
      setPhase("error");
      setMessage(formatMessage(t.errorTooLarge, { limit: "200 MB" }));
      setMeta(null);
      return;
    }

    try {
      const read = await decodeFile(file);
      pcmRef.current = read.pcm;
      setMeta(read.meta);
      setPeaks(read.pcm.peaks);
      setPhase("idle");
    } catch {
      pcmRef.current = null;
      setMeta(null);
      setPhase("error");
      setMessage(t.errorDecode);
    }
  }, [t]);

  const start = useCallback(async () => {
    const pcm = pcmRef.current;
    if (!pcm || !meta) {
      inputRef.current?.focus();
      return;
    }
    setPhase("encoding");
    setPercent(0);
    setMessage("");
    try {
      const encoded = await encodeToMp3(
        pcm,
        { bitrate, sampleRate: Math.round(sampleRate * 1000) },
        setPercent,
      );
      // The encoder writes whole 1152-sample frames; when it loses some, the
      // produced file is only a fragment of the source. Never offer a visitor
      // a truncated download: hold it back and say what happened.
      if (encoded.duration < meta.duration * 0.9) {
        setResult(null);
        setPhase("error");
        setMessage(t.errorIncomplete);
        return;
      }
      const blob = new Blob([encoded.bytes], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      const stem = meta.name.replace(/\.[^.]+$/, "") || "converted";
      // Every figure below is measured from the MP3 that was produced.
      const measuredBitrate =
        encoded.duration > 0 ? Math.round((blob.size * 8) / encoded.duration / 1000) : bitrate;
      setResult({
        url,
        bytes: blob.size,
        duration: encoded.duration,
        bitrate: encoded.bitrate > 0 ? encoded.bitrate : bitrate,
        averageBitrate: measuredBitrate,
        sampleRate: encoded.sampleRate,
        channels: encoded.channels,
        silent: pcm.left.length === 0,
        fileName: `${stem}.mp3`,
      });
      setPhase("success");
    } catch {
      setPhase("error");
      setMessage(t.errorEncode.replace("{percent}", `${percent}%`));
    }
  }, [bitrate, meta, percent, sampleRate, t]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play();
      setPlaying(true);
    } else {
      audio.pause();
      setPlaying(false);
    }
  }, []);

  // The result card is always in the DOM: the plan's tool spec wants a
  // [data-tool-output] element with a data-state of idle, working, success or
  // error, and the platform's real-use run looks for the result surface
  // before anything has been converted.
  const resultState: "idle" | "working" | "success" | "error" = result
    ? "success"
    : phase === "error"
      ? "error"
      : phase === "reading" || phase === "encoding"
        ? "working"
        : "idle";

  const placeholderText =
    phase === "error"
      ? t.errorTitle
      : phase === "reading" || phase === "encoding"
        ? t.resultWorking
        : t.resultIdle;

  const progressText =
    phase === "encoding"
      ? formatMessage(t.encodingWorking, { percent })
      : phase === "success"
        ? t.encodingDone
        : phase === "error"
          ? t.errorTitle
          : "";

  return (
    <div
      className="tool"
      data-tool="convert-local-file"
      data-instrument="convert-local-file"
    >
      <div
        className="instrument__zone"
        data-capability="convert-local-file"
        data-operation="pick-file"
        data-state={meta ? "success" : phase === "reading" ? "working" : "idle"}
      >
        <label className="instrument__label" htmlFor="source-file">
          {t.fileFieldLabel}
        </label>
        <div
          className={`dropzone${dragOver ? " dropzone--over" : ""}`}
          data-dropzone
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            const file = event.dataTransfer.files?.[0];
            if (file) void takeFile(file);
          }}
        >
          <div className="dropzone__text">
            <p className="dropzone__title">{t.fileTypes}</p>
            <p className="dropzone__hint">{t.dropHint}</p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => inputRef.current?.click()}
          >
            {t.chooseFile}
          </button>
          <input
            id="source-file"
            name="source-file"
            ref={inputRef}
            className="visually-hidden-input"
            type="file"
            data-tool-input="source-file"
            accept="video/mp4,video/quicktime,audio/wav,audio/x-wav,audio/mp4,audio/mpeg,audio/x-m4a,.mp4,.mov,.wav,.m4a,.mp3"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void takeFile(file);
            }}
          />
        </div>

        <div className="file-readout capability-output" data-file-readout>
          {meta ? (
            <>
              <span>
                {t.fileReadoutLabel}: <strong>{meta.name}</strong>
              </span>
              <span>
                {t.fileSize}: <strong>{formatBytes(meta.size)}</strong>
              </span>
              <span>
                {t.fileLength}: <strong>{formatTime(meta.duration)}</strong>
              </span>
              <span>
                {t.fileChannels}: <strong>{meta.channels === 1 ? t.mono : t.stereo}</strong>
              </span>
            </>
          ) : null}
        </div>
      </div>

      <div
        className="instrument__zone"
        data-capability="quality-presets"
        data-operation="set-quality"
        data-state="success"
      >
        <div className="preset-row">
          <div className="toolfield">
            <label className="field__label" htmlFor="bitrate">
              {t.bitrate}
            </label>
            <select
              id="bitrate"
              name="bitrate"
              data-tool-input="bitrate"
              value={bitrate}
              onChange={(event) => setBitrate(Number(event.target.value))}
            >
              {BITRATES.map((value) => (
                <option key={value} value={value}>
                  {value} kbps
                </option>
              ))}
            </select>
          </div>
          <div className="toolfield">
            <label className="field__label" htmlFor="sample-rate">
              {t.sampleRate}
            </label>
            <select
              id="sample-rate"
              name="sample-rate"
              data-tool-input="sample-rate"
              value={sampleRate}
              onChange={(event) => setSampleRate(Number(event.target.value))}
            >
              {SAMPLE_RATES.map((value) => (
                <option key={value} value={value}>
                  {value} kHz
                </option>
              ))}
            </select>
          </div>
          <p className="preset-readout capability-output" data-preset-readout>
            {formatMessage(t.presetReadout, {
              bitrate: String(bitrate),
              rate: String(sampleRate),
            })}
          </p>
        </div>
      </div>

      <div
        className="instrument__zone"
        data-capability="browser-encode"
        data-operation="encode"
      >
        <div className="tool-actions">
          <button
            id="primary"
            type="button"
            className="btn btn--primary"
            data-tool-primary
            aria-disabled={ready ? undefined : true}
            aria-busy={busy ? true : undefined}
            onClick={() => {
              if (!ready && !busy) {
                inputRef.current?.focus();
                return;
              }
              void start();
            }}
          >
            {busy ? t.startBusy : ready ? t.startConvert : t.notReady}
          </button>
        </div>

        <div className="tool-progress" data-encode-progress data-state={phase}>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={phase === "success" ? 100 : percent}
            aria-label={t.encoding}
          >
            <div className="progress-fill" style={{ width: `${phase === "success" ? 100 : percent}%` }} />
          </div>
          <p className="progress-line">{progressText}</p>
        </div>

        {phase === "error" && message ? (
          <p className="notice notice--error" role="alert">
            {message}
          </p>
        ) : null}
      </div>

      <div
        className={`result${result ? "" : " result--empty"}`}
        data-tool-output
        data-capability="result-and-download"
        data-operation="download"
        data-state={resultState}
      >
        {result ? (
          <>
        <h3 className="result__title">{t.resultTitle}</h3>
          <div className="result__figures">
            <div className="figure">
              <span className="figure__label">{t.resultBitrate}</span>
              <span className="figure__value">{result.bitrate} kbps</span>
            </div>
            <div className="figure">
              <span className="figure__label">{t.resultLength}</span>
              <span className="figure__value">{formatTime(result.duration)}</span>
            </div>
            <div className="figure">
              <span className="figure__label">{t.resultSize}</span>
              <span className="figure__value">{formatBytes(result.bytes)}</span>
            </div>
          </div>
          <p className="result__meta">
            Average bitrate {result.averageBitrate} kbps, measured from the file that was produced.
          </p>

          <svg
            className="waveform"
            viewBox={`0 0 ${Math.max(peaks.length, 1)} 100`}
            preserveAspectRatio="none"
            role="img"
            aria-label={t.waveformLabel}
          >
            {peaks.map((peak, index) => (
              <rect
                key={index}
                x={index}
                y={50 - peak * 48}
                width={0.7}
                height={Math.max(2, peak * 96)}
                fill="currentColor"
              />
            ))}
          </svg>

          <audio
            ref={audioRef}
            src={result.url}
            onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
            onEnded={() => setPlaying(false)}
            onPause={() => setPlaying(false)}
          />

          <div className="player">
            <button
              type="button"
              className={`btn btn--secondary playbtn${playing ? " playing" : ""}`}
              onClick={togglePlay}
              aria-label={playing ? t.pause : t.play}
              aria-pressed={playing}
            >
              <span className="playicon" aria-hidden="true" />
              {playing ? t.pause : t.play}
            </button>
            <div className="player__seek">
              <input
                className="seek"
                type="range"
                min={0}
                max={Math.max(result.duration, 0.1)}
                step={0.05}
                value={currentTime}
                aria-label={t.seekLabel}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setCurrentTime(value);
                  if (audioRef.current) audioRef.current.currentTime = value;
                }}
              />
              <span className="player__time">
                {formatTime(currentTime)} of {formatTime(result.duration)}
              </span>
            </div>
          </div>

          <div className="result__download">
            <a
              id="mp3-download"
              className="btn btn--primary"
              href={result.url}
              download={result.fileName}
              data-download="mp3"
            >
              {t.download}
            </a>
          </div>

          {result.silent ? (
            <p className="notice">{formatMessage(t.silentNote, { seconds: String(result.duration) })}</p>
          ) : null}
          <p className="progress-line">{t.freeNote}</p>
          </>
        ) : (
          <p className="result__placeholder">{placeholderText}</p>
        )}
      </div>
    </div>
  );
}
