"use client";

// Lot 78c (R04) — « Revenir sur ce point » : un point écarté par « Non » redevient une question. Pour les
// contrats, tous les prestataires écartés reviennent.
import { useActionState } from "react";
import { ErrorNotice } from "@/app/ui/notices";
import { dismissTakeoverPointAction } from "./takeover-question-actions";

export function TakeoverRestoreButton({ eventId, point, label, title }: { eventId: string; point: string; label: string; title: string }) {
  const [state, action, pending] = useActionState(dismissTakeoverPointAction, {});
  return (
    <form action={action} className="takeover-point-actions">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="point" value={point} />
      <input type="hidden" name="dismissed" value="0" />
      <button type="submit" className="button-secondary" disabled={pending}>
        {label}
        <span className="sr-only"> — {title}</span>
      </button>
      {state.error ? <ErrorNotice>{state.error}</ErrorNotice> : null}
    </form>
  );
}
