import { useSession } from "@agent-native/core/client/use-session";
import { IconClock } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";

import { signOutFromPortal } from "@/lib/supabase-auth";

const idleMs = 90_000;
const warningMs = 30_000;
const activityEvents = ["pointermove", "pointerdown", "keydown", "wheel", "input", "click"];

type Warning = null | number | "closing" | "retry";
type Activity =
  | { type: "activity"; at: number; confirmed: boolean }
  | { type: "sync"; joinedAt: number }
  | { type: "deadline"; joinedAt: number; at: number };

export function SessionIdleWarning() {
  const { session, status } = useSession();
  const accountId = session?.userId ?? session?.email;
  return status === "authenticated" && accountId ? <IdleWarning key={accountId} accountId={accountId} /> : null;
}

function IdleWarning({ accountId }: { accountId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const actions = useRef<{ continue: () => void; signOut: () => void }>(null);
  const [warning, setWarning] = useState<Warning>(null);
  const open = warning !== null;

  useEffect(() => {
    const joinedAt = Date.now();
    let lastActivity = joinedAt;
    let synced = false;
    let lastBroadcast = 0;
    let timeout: number;
    let leaving = false;
    let pending = false;
    let disposed = false;
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(`portal-activity:${accountId}`) : null;

    async function signOut() {
      if (pending) return;
      pending = true;
      leaving = true;
      window.clearTimeout(timeout);
      setWarning("closing");
      try {
        await signOutFromPortal();
      } catch {
        pending = false;
        if (!disposed) setWarning("retry");
      }
    }

    function check() {
      if (leaving) return;
      window.clearTimeout(timeout);
      const untilWarning = lastActivity + idleMs - Date.now();
      const untilSignOut = untilWarning + warningMs;
      if (untilSignOut <= 0) {
        void signOut();
      } else if (untilWarning <= 0) {
        const seconds = Math.ceil(untilSignOut / 1000);
        setWarning(seconds);
        timeout = window.setTimeout(check, untilSignOut - (seconds - 1) * 1000);
      } else {
        setWarning(null);
        timeout = window.setTimeout(check, untilWarning);
      }
    }

    function retryWhenOnline() {
      if (leaving) void signOut();
    }

    function recordActivity(event: Event) {
      if (!event.isTrusted || leaving) return;
      const at = Date.now();
      if (at >= lastActivity + idleMs) {
        check();
        return;
      }
      lastActivity = at;
      if (at - lastBroadcast >= 500) {
        channel?.postMessage({ type: "activity", at, confirmed: false } satisfies Activity);
        lastBroadcast = at;
      }
    }

    function receiveActivity({ data }: MessageEvent<Activity>) {
      if (leaving || !data) return;
      if (data.type === "sync") {
        channel?.postMessage({ type: "deadline", joinedAt: data.joinedAt, at: lastActivity } satisfies Activity);
        return;
      }
      if (!Number.isFinite(data.at)) return;
      const at = Math.min(data.at, Date.now());
      if (data.type === "deadline") {
        if (data.joinedAt !== joinedAt || lastBroadcast !== 0 || (synced && at <= lastActivity)) return;
      } else if (at <= lastActivity || (at >= lastActivity + idleMs && !data.confirmed)) {
        return;
      }
      synced = true;
      lastActivity = at;
      check();
    }

    actions.current = {
      continue() {
        if (leaving) return;
        const at = Date.now();
        if (at >= lastActivity + idleMs + warningMs) {
          check();
          return;
        }
        lastActivity = at;
        lastBroadcast = at;
        channel?.postMessage({ type: "activity", at, confirmed: true } satisfies Activity);
        check();
      },
      signOut: () => void signOut(),
    };

    check();
    for (const event of activityEvents) window.addEventListener(event, recordActivity, { capture: true, passive: true });
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("online", retryWhenOnline);
    channel?.addEventListener("message", receiveActivity);
    channel?.postMessage({ type: "sync", joinedAt } satisfies Activity);
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      for (const event of activityEvents) window.removeEventListener(event, recordActivity, true);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("online", retryWhenOnline);
      channel?.close();
      actions.current = null;
    };
  }, [accountId]);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    continueButton.current?.focus();
    return () => element.close();
  }, [open]);

  return (
    <dialog ref={dialog} className="session-idle-dialog" role="alertdialog" aria-labelledby="session-idle-title" aria-describedby="session-idle-description" onCancel={(event) => event.preventDefault()}>
      <div className="session-idle-icon" aria-hidden="true"><IconClock size={24} /></div>
      <h2 id="session-idle-title">{warning === "closing" ? "Cerrando sesión…" : warning === "retry" ? "No se pudo cerrar la sesión" : "¿Deseas continuar en el portal?"}</h2>
      <p id="session-idle-description" role={warning === "retry" ? "alert" : undefined}>
        {warning === "closing" ? "Espera un momento mientras se cierra tu sesión." : warning === "retry" ? "Comprueba tu conexión y vuelve a intentar cerrar la sesión." : "Por seguridad, tu sesión se cerrará automáticamente si no confirmas que deseas continuar."}
      </p>
      {typeof warning === "number" && <p className="session-idle-countdown" role="timer">Cierre en <strong>{warning} {warning === 1 ? "segundo" : "segundos"}</strong></p>}
      {warning !== "closing" && <div className="session-idle-actions">
        <button type="button" className="outline-button" onClick={() => actions.current?.signOut()}>{warning === "retry" ? "Reintentar cierre" : "Cerrar sesión"}</button>
        {typeof warning === "number" && <button type="button" className="primary-button" ref={continueButton} onClick={() => actions.current?.continue()}>Continuar sesión</button>}
      </div>}
    </dialog>
  );
}
