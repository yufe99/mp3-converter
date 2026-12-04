// MP3 Converter — the site's own real-use check.
// Run against the deployed site: SHIPSITE_URL=... node checks/verify-live.mjs
import { chromium } from "playwright";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

const URL_BASE = process.env.SHIPSITE_URL || "http://localhost:4173";
const OUT = [];

function record(name, ok, detail) {
  OUT.push({ name, ok, detail });
}

async function runTool(page, fixturePath) {
  const result = { ok: false, detail: "" };
  await page.goto(`${URL_BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-tool='convert-local-file']");
  await page.setInputFiles("#convert-file", fixturePath);
  // The file is read in the browser; the readout fills before the start is ready.
  await page.waitForSelector("[data-file-readout] strong", { timeout: 120000 });
  const ready = await page.getAttribute("[data-tool-primary]", "aria-disabled");
  result.detail += `file read (primary aria-disabled=${ready}); `;
  await page.click("[data-tool-primary]");
  await page.waitForSelector("[data-tool-output][data-state='success']", { timeout: 480000 });
  const figures = await page.$$eval("[data-tool-output] .figure__value", (nodes) =>
    nodes.map((n) => n.textContent?.trim() || ""),
  );
  result.detail += `result ${figures.join(" / ")}; `;
  return result;
}

async function checkPlayback(page) {
  const play = page.locator(".playbtn");
  await play.waitFor({ timeout: 30000 });
  const before = await page.locator(".playbtn").getAttribute("aria-label");
  await play.click();
  await page.waitForTimeout(1200);
  const playing = await page.evaluate(() => {
    const audio = document.querySelector("audio");
    return audio ? { paused: audio.paused, t: audio.currentTime } : null;
  });
  const during = await page.locator(".playbtn").getAttribute("aria-label");
  await play.click();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => {
    const audio = document.querySelector("audio");
    return audio ? { paused: audio.paused, t: audio.currentTime } : null;
  });
  const pausedLabel = await page.locator(".playbtn").getAttribute("aria-label");
  const ok =
    !!playing &&
    playing.paused === false &&
    playing.t > 0 &&
    after &&
    after.paused === true &&
    before !== during &&
    during !== pausedLabel;
  record("play/pause", ok, `label ${before}->${during}->${pausedLabel}, audio ${JSON.stringify(playing)} -> ${JSON.stringify(after)}`);
  return ok;
}

async function checkSeek(page) {
  const seek = page.locator("input.seek");
  await seek.waitFor({ timeout: 30000 });
  const duration = await page.evaluate(() => {
    const audio = document.querySelector("audio");
    return audio ? audio.duration : 0;
  });
  await page.locator("input.seek").evaluate((el) => {
    const input = el;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(input, String(Math.min(5, Number(input.max) / 2)));
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForTimeout(600);
  const t = await page.evaluate(() => {
    const audio = document.querySelector("audio");
    return audio ? audio.currentTime : -1;
  });
  record("seek", t > 0.5, `duration ${duration.toFixed(1)}s, currentTime after seek ${t.toFixed(2)}s`);
}

async function checkDownload(page) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    page.click("a[data-download='mp3']"),
  ]);
  const file = await download.path();
  const bytes = readFileSync(file);
  const head = bytes.subarray(0, 4).toString("latin1");
  const ok = head.startsWith("ID3") || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  record("download mp3", ok, `${download.suggestedFilename()}, ${bytes.length} bytes, head ${JSON.stringify(head)}`);
  return bytes.length;
}

async function checkOverflow(page, width) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth - doc.clientWidth;
  });
  return overflow;
}

async function firstScreen(page) {
  const boxes = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: r.height };
    };
    return {
      primary: pick("[data-tool-primary]"),
      dropzone: pick("[data-dropzone]"),
      output: pick("[data-tool-output]"),
      viewport: window.innerHeight,
    };
  });
  return boxes;
}

async function main() {
  mkdirSync(".cache/shots", { recursive: true });
  const manifest = process.env.SHIPSITE_FIXTURES
    ? JSON.parse(process.env.SHIPSITE_FIXTURES)
    : null;
  let fixture = null;
  if (manifest && manifest.dir) {
    for (const a of manifest.assignments || []) {
      const f = manifest.fixtures?.[a.fixture];
      if (f && f.file) {
        const p = path.join(process.cwd(), manifest.dir, f.file);
        if (existsSync(p)) {
          fixture = { path: p, tool: a.tool, id: a.fixture, meta: f };
          break;
        }
      }
    }
  }
  if (!fixture) {
    record("fixture", false, "no real fixture found in SHIPSITE_FIXTURES");
    console.log(`VERIFY_LIVE ${JSON.stringify({ controls: OUT, downloads: [], overflow: [], consoleErrors: [], failedRequests: [] })}`);
    process.exit(1);
  }

  const browser = await chromium.launch();
  const consoleErrors = [];
  const failedRequests = [];
  const overflow = [];

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!text.includes("[Report Only]") && !text.includes("delivered in report-only mode")) {
        consoleErrors.push(text.slice(0, 300));
      }
    }
  });
  page.on("requestfailed", (req) => {
    if (req.url().startsWith(URL_BASE)) failedRequests.push(`${req.url()} ${req.failure()?.errorText || ""}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && res.url().startsWith(URL_BASE)) failedRequests.push(`${res.status()} ${res.url()}`);
  });

  const run = await runTool(page, fixture.path);
  record("convert real file", run.ok, run.detail);

  const fs = await firstScreen(page);
  record(
    "first screen at 1440",
    !!fs.primary && fs.primary.bottom < fs.viewport && fs.primary.height >= 40,
    `primary bottom ${fs.primary?.bottom} vs viewport ${fs.viewport}`,
  );

  const playbackOk = await checkPlayback(page);
  await checkSeek(page);
  await checkDownload(page);

  const ovDesktop = await checkOverflow(page, 1440);
  overflow.push({ width: 1440, px: ovDesktop });
  record("overflow desktop", ovDesktop <= 1, `${ovDesktop}px`);

  // Phone: the same core job, with WebGPU missing.
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  await phone.addInitScript(() => {
    delete Navigator.prototype.gpu;
  });
  const phonePage = await phone.newPage();
  phonePage.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!text.includes("[Report Only]") && !text.includes("delivered in report-only mode")) {
        consoleErrors.push(`phone: ${text.slice(0, 300)}`);
      }
    }
  });
  phonePage.on("requestfailed", (req) => {
    if (req.url().startsWith(URL_BASE)) failedRequests.push(`phone ${req.url()}`);
  });
  const phoneRun = await runTool(phonePage, fixture.path);
  record("convert on phone", phoneRun.ok, phoneRun.detail);
  const pfs = await firstScreen(phonePage);
  record(
    "phone first screen",
    !!pfs.primary && pfs.primary.top < pfs.viewport,
    `primary top ${pfs.primary?.top} vs viewport ${pfs.viewport}`,
  );
  const ovPhone = await checkOverflow(phonePage, 390);
  overflow.push({ width: 390, px: ovPhone });
  record("overflow phone", ovPhone <= 1, `${ovPhone}px`);

  await page.screenshot({ path: ".cache/shots/desktop.png", fullPage: false });
  await phonePage.screenshot({ path: ".cache/shots/phone.png", fullPage: false });

  await browser.close();

  const failed = OUT.filter((c) => !c.ok);
  console.log(
    `VERIFY_LIVE ${JSON.stringify({
      controls: OUT,
      downloads: OUT.filter((c) => c.name.startsWith("download")),
      overflow,
      consoleErrors,
      failedRequests,
      realInput: [{ tool: fixture.tool, fixtures: [fixture.id], ok: phoneRun.ok && run.ok }],
    })}`,
  );
  process.exit(failed.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0 ? 0 : 1);
}

main();
