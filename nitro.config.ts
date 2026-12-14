export default {
  // PDF.js loads its worker and native canvas at runtime.
  traceDeps: ["pdfjs-dist*", "@napi-rs/canvas*"],
};
