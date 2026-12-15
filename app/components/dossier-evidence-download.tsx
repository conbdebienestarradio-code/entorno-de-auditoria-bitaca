import { recheckSessionAfterUnauthorized } from "@agent-native/core/client/use-session";
import { useState, type ReactNode } from "react";

import { actaRequirementId, maxEvidenceParts } from "../lib/dossier-evidence";

export default function DossierEvidenceDownload({ path, requirementId, fileName, className, label, children }: {
  path: string;
  requirementId: string;
  fileName: string;
  className?: string;
  label?: string;
  children?: ReactNode;
}) {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setDownloading(true);
    setFailed(false);
    try {
      const parts: Blob[] = [];
      let total = 1;
      for (let part = 0; part < total; part++) {
        const response = await fetch(`${path}&part=${part}`);
        if (response.status === 401) recheckSessionAfterUnauthorized();
        const count = Number(response.headers.get("X-Evidence-Parts"));
        if (!response.ok || !Number.isInteger(count) || count < 1 || count > maxEvidenceParts || (part > 0 && count !== total)) throw new Error();
        total = count;
        parts.push(await response.blob());
      }
      const url = URL.createObjectURL(new Blob(parts, { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  }

  if (requirementId !== actaRequirementId) return <a className={className} href={path} aria-label={label}>{children ?? fileName}</a>;
  return <>
    <button type="button" className={className ?? "text-action"} aria-label={label} onClick={() => void download()} disabled={downloading}>
      {downloading ? "Descargando…" : children ?? fileName}
    </button>
    {failed && <small role="alert">No se pudo descargar el archivo. Inténtalo de nuevo.</small>}
  </>;
}
