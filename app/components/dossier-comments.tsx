import { recheckSessionAfterUnauthorized } from "@agent-native/core/client/use-session";
import { IconMessageCircle, IconPaperclip, IconSend } from "@tabler/icons-react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { dossierCommentMaxLength, dossierComplementLimitMb, evidenceBytesPerMb } from "../lib/dossier-evidence";
import type readComments from "../../server/routes/api/dossier-comments.get";

type HistoryPage = Extract<Awaited<ReturnType<typeof readComments>>, { comments: unknown }>;
const dateFormat = new Intl.DateTimeFormat("es-VE", { dateStyle: "medium", timeStyle: "short" });

async function requestComments(url: string, init: RequestInit, fallback: string) {
  const response = await fetch(url, init);
  if (response.status === 401) recheckSessionAfterUnauthorized();
  if (response.ok) return response;
  if (response.status === 413) throw new Error(`El adjunto supera el límite de ${dossierComplementLimitMb} MB.`);
  const payload = response.status < 500 ? await response.json().catch(() => null) : null;
  throw new Error(payload?.statusMessage ?? payload?.statusText ?? fallback);
}

export default function DossierComments({ accountId, organizationId, dossierId, requirementId }: {
  accountId: string;
  organizationId: string;
  dossierId: string;
  requirementId: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const log = useRef<HTMLOListElement>(null);
  const followLatest = useRef(true);
  const path = `/api/dossier-comments?${new URLSearchParams({ organizationId, dossierId, requirementId })}`;
  const queryKey = ["dossier-comments", accountId, dossierId, requirementId] as const;
  const client = useQueryClient();
  const history = useInfiniteQuery({
    queryKey, enabled: open, initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }): Promise<HistoryPage> => (await requestComments(
      pageParam ? `${path}&cursor=${encodeURIComponent(pageParam)}` : path, { signal }, "No se pudo cargar la conversación.",
    )).json(),
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: open ? 20_000 : false,
  });
  const send = useMutation({
    mutationFn: (body: FormData) => requestComments(path, { method: "POST", body }, "No se pudo enviar el comentario. Inténtalo de nuevo."),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  const comments = history.data?.pages.flatMap((page) => page.comments).reverse() ?? [];
  const newestId = comments[comments.length - 1]?.id;
  const fileError = attachment?.size === 0 ? "El archivo está vacío."
    : attachment && attachment.size > dossierComplementLimitMb * evidenceBytesPerMb ? `El adjunto supera el límite de ${dossierComplementLimitMb} MB.` : "";

  useEffect(() => {
    if (open && followLatest.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [newestId, open]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (send.isPending || fileError || (!message.trim() && !attachment)) return;
    const form = event.currentTarget;
    const body = new FormData();
    body.set("message", message.trim());
    if (attachment) body.set("attachment", attachment);
    followLatest.current = true;
    send.mutate(body, { onSuccess: () => { form.reset(); setMessage(""); setAttachment(null); } });
  }

  return <details className="dossier-comments" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary><IconMessageCircle size={18} aria-hidden="true" /> Conversación del requisito</summary>
    <div className="dossier-comments-content">
      <p>Comparte aclaraciones y documentos de apoyo con la otra parte. Los adjuntos complementarios no suman puntos ni cambian el estado del requisito.</p>
      {history.isPending && <p role="status">Cargando conversación…</p>}
      {history.isError && <div className="dossier-evidence-actions"><p className="form-error" role="alert">{history.error.message}</p><button type="button" className="outline-button small" onClick={() => void history.refetch()}>Reintentar</button></div>}
      {history.isSuccess && !comments.length && <p>Todavía no hay comentarios. Escribe el primero.</p>}
      {history.hasNextPage && <button type="button" className="outline-button small" onClick={() => void history.fetchNextPage()} disabled={history.isFetching}>{history.isFetchingNextPage ? "Cargando…" : "Ver mensajes anteriores"}</button>}
      {comments.length > 0 && <ol ref={log} className="dossier-comments-history" aria-label="Historial de conversación" aria-live="polite" onScroll={(event) => {
        const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
        followLatest.current = scrollHeight - scrollTop - clientHeight < 48;
      }}>
        {comments.map((comment) => <li key={comment.id} data-mine={comment.mine}>
          <div className="dossier-comment-meta"><strong>{comment.authorRole === "auditoria" ? "Auditoría" : "Empresa"}{comment.mine && " · Tú"}</strong><time dateTime={comment.createdAt}>{dateFormat.format(new Date(comment.createdAt))}</time></div>
          {comment.message && <p>{comment.message}</p>}
          {comment.fileName && <a className="dossier-comment-attachment" href={`${path}&attachment=${encodeURIComponent(comment.id)}`} download={comment.fileName}><IconPaperclip size={15} aria-hidden="true" /><span>{comment.fileName}<small>Archivo complementario</small></span></a>}
        </li>)}
      </ol>}
      <form className="dossier-evidence-form dossier-comments-form" onSubmit={submit}>
        <label htmlFor={`${id}-message`}>Escribir un comentario</label>
        <textarea id={`${id}-message`} rows={3} maxLength={dossierCommentMaxLength} value={message} disabled={send.isPending} onChange={(event) => setMessage(event.currentTarget.value)} />
        <label htmlFor={`${id}-attachment`}>Adjuntar archivo complementario (opcional)</label>
        <input id={`${id}-attachment`} type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" aria-describedby={`${id}-limits`} aria-invalid={Boolean(fileError)} disabled={send.isPending} onChange={(event) => setAttachment(event.currentTarget.files?.[0] ?? null)} />
        <small id={`${id}-limits`}>PDF, DOCX, XLSX, JPG o PNG · hasta {dossierComplementLimitMb} MB por archivo</small>
        {fileError && <p className="form-error" role="alert">{fileError}</p>}
        {send.isError && <p className="form-error" role="alert">{send.error.message}</p>}
        <button className="primary-button small" type="submit" disabled={send.isPending || Boolean(fileError) || (!message.trim() && !attachment)}><IconSend size={16} aria-hidden="true" /> {send.isPending ? "Enviando…" : "Enviar mensaje"}</button>
      </form>
    </div>
  </details>;
}
