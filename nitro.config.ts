import { cpSync, existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

type NitroBuild = {
  options: { output: { serverDir: string } };
  hooks: { hook(name: "compiled", callback: () => void): void };
};

export default {
  // PDF.js loads its worker and native canvas at runtime.
  traceDeps: ["pdfjs-dist*", "@napi-rs/canvas*"],
  modules: [({ options, hooks }: NitroBuild) => {
    hooks.hook("compiled", () => {
      const modules = join(options.output.serverDir, "node_modules");
      if (!existsSync(join(modules, "@napi-rs/canvas"))) return;

      const require = createRequire(import.meta.url);
      const pdfRequire = createRequire(require.resolve("pdfjs-dist/legacy/build/pdf.mjs"));
      const canvasRequire = createRequire(pdfRequire.resolve("@napi-rs/canvas"));
      const { header } = process.report.getReport() as { header: { glibcVersionRuntime?: string } };
      const libc = process.platform === "linux" ? (header.glibcVersionRuntime ? "-gnu" : "-musl") : "";
      const variant = `@napi-rs/canvas-${process.platform}-${process.arch}${libc}`;
      const manifest = canvasRequire.resolve(`${variant}/package.json`);
      cpSync(realpathSync(dirname(manifest)), join(modules, variant), { recursive: true });
    });
  }],
};
