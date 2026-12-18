// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // chrome
  skipToContent: "Skip to content",
  menuLabel: "Menu",
  menuOpen: "Open the menu",
  menuClose: "Close the menu",
  mainNavigation: "Main navigation",
  footerNavigation: "Footer navigation",
  convertCta: "Convert a file",
  brandHome: "MP3 Converter",
  builtWith: "Built with ShipSite",
  faqHeading: "Questions people ask",

  // pricing
  billingPeriod: "Billing period",
  monthly: "Monthly",
  yearly: "Yearly",
  freePlanName: "Free",
  paidPlansNote:
    "Paid checkout is not open yet, so there is nothing to buy on this page. The free plan converts one file at a time, up to 200 MB, with no account and no card.",

  // contact
  contactEmailLabel: "Your email address",
  contactEmailHint: "We reply to this address, and nowhere else.",
  contactMessageLabel: "Your message",
  contactMessageHint: "Tell us what happened and include the details listed on this page.",
  contactSubmit: "Send the message",
  contactSending: "Sending your message…",
  contactSuccess: "Your message is stored. We reply to the address you wrote from.",
  contactError: "The message could not be sent. Try again in a moment.",

  // the tool
  toolName: "MP3 converter",
  fileFieldLabel: "Choose the file to convert",
  chooseFile: "Choose file",
  dropHint: "or drop the file here",
  fileTypes: "MP4, MOV, WAV, M4A or MP3 · up to 200 MB",
  dropzoneLabel: "Drop zone for the file to convert",
  fileReadoutLabel: "File",
  fileSize: "Size",
  fileLength: "Length",
  fileChannels: "Channels",
  mono: "mono",
  stereo: "stereo",
  reading: "Reading the audio",
  audioRead: "Audio read · 100%",
  encoding: "Encoding",
  encodingWorking: "Encoding · {percent}%",
  encodingDone: "Encoding finished · 100%",
  bitrate: "Bitrate",
  sampleRate: "Sample rate",
  presetReadout: "{bitrate} kbps CBR · {rate} kHz",
  startConvert: "Convert to MP3",
  startBusy: "Converting…",
  startAgain: "Convert another file",
  notReady: "Choose a file first",
  resultTitle: "Your MP3 is ready",
  resultIdle: "Your converted MP3 will appear here.",
  resultWorking: "Converting your file…",
  resultSize: "File size",
  resultBitrate: "Bitrate",
  resultLength: "Length",
  play: "Play",
  pause: "Pause",
  download: "Download MP3",
  downloadLabel: "Download the converted MP3 file",
  seekLabel: "Position in the converted MP3",
  timeReadout: "{current} of {total}",
  waveformLabel: "Waveform of the converted MP3",
  errorTitle: "That file could not be converted",
  errorDecode: "This browser could not read the audio inside this file. Export the audio again and drop that file here.",
  errorTooLarge: "This file is over the {limit} the free plan allows. Trim it or choose a smaller file.",
  errorEncode: "The encoder stopped at {percent}. Try again, or choose a lower bitrate.",
  errorIncomplete: "The conversion came out incomplete. Try again, or choose another preset.",
  errorEmpty: "Choose a file first, then convert it.",
  silentNote: "This file carries no audio samples, so the MP3 holds {seconds} seconds of silence.",
  freeNote: "Free plan: one file at a time, up to 200 MB, up to 256 kbps.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
