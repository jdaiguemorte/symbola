"use client";

// Lot 73e (PRE-02, HUB-08 ; spécification du lot 73, § 5.5, critères 6 à 8 ; V14, P10, P11 ; page 21 des
// maquettes du lot 68) — « Relancer… », la même fenêtre depuis la ligne du budget, « Aujourd'hui », la
// Synthèse et la fenêtre du poste. Elle remplace « Noter une relance » (lot 65d).
//
// 1 · Le joindre : le contact de la fiche, son téléphone (lien tel:), son e-mail ; le message type visible
//     d'emblée (au 73f, le modèle de l'agence) ; « Copier le message » (« Message copié »), « Ouvrir dans ma
//     messagerie » (mailto: avec l'objet et le message). Symbola n'envoie rien, pour toutes les agences (P11).
// 2 · Noter ce que vous avez fait : « Comment ? » sans rien de coché ; copier le message ou ouvrir la
//     messagerie choisit « E-mail », toucher le numéro choisit « Téléphone », et le dit ; « Le » (aujourd'hui,
//     jamais dans l'avenir) ; « Me le rappeler » (3 jours par défaut) ; une note facultative.
//
// Ses textes arrivent avec le message (vendorReminderDraftAction, espace réservé au serveur) : rien de plus
// dans le poids de chaque page. Après « Noter la relance », le message de retour dit « Relance de … notée. »
// avec « Annuler » dix secondes, et l'écran se relit (la ligne du budget dit aussitôt la relance). Fenêtre
// native (ADR 0107) : fond assombri, Échap ferme ; une page entière sur téléphone.
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { FreeTextNotice } from "@/app/ui/free-text-notice";
import { RequiredLegend, RequiredMark } from "@/app/ui/required-mark";
import { useFeedback } from "@/app/ui/feedback";
import { noteVendorReminderAction, undoVendorReminderAction, vendorReminderDraftAction, type NoteReminderState, type ReminderDialog } from "@/app/accueil/actions";

const CHANNELS = ["phone", "email", "sms", "in_person"] as const;
type Channel = (typeof CHANNELS)[number];
const RECALLS = ["2", "3", "7", "14", "none"] as const;
type Reason = "copy" | "mail" | "phone" | null;

function mailtoOf(to: string, subject: string, body: string): string {
  const query = new URLSearchParams({ subject, body }).toString().replace(/\+/g, "%20");
  return `mailto:${encodeURIComponent(to)}?${query}`;
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function VendorReminderButton({
  eventId,
  candidateId,
  vendorName,
  className,
  onSaved,
}: {
  eventId: string;
  candidateId: string;
  vendorName: string;
  className?: string;
  // Un tableau chargé côté navigateur (la comparaison d'un poste) se relit ici (lot 69, C-50).
  onSaved?: (() => void) | undefined;
}) {
  const t = useTranslations("Today.reminder");
  const [open, setOpen] = useState(false);
  return (
    <div className="today-action">
      <button type="button" className={className ?? "button-secondary"} onClick={() => setOpen(true)} aria-haspopup="dialog">
        {t("button")}
        <span className="sr-only"> — {vendorName}</span>
      </button>
      {open ? <VendorReminderDialog eventId={eventId} candidateId={candidateId} vendorName={vendorName} onClose={() => setOpen(false)} onSaved={onSaved} /> : null}
    </div>
  );
}

function VendorReminderDialog({ eventId, candidateId, vendorName, onClose, onSaved }: { eventId: string; candidateId: string; vendorName: string; onClose: () => void; onSaved?: (() => void) | undefined }) {
  const t = useTranslations("Today.reminder");
  const router = useRouter();
  const locale = useLocale();
  const feedback = useFeedback();
  const dialog = useRef<HTMLDialogElement>(null);
  const firstChannel = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<ReminderDialog | null | undefined>(undefined);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [reason, setReason] = useState<Reason>(null);
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const [missing, setMissing] = useState(false);
  const [state, formAction, pending] = useActionState<NoteReminderState, FormData>(noteVendorReminderAction, {});
  const ids = { title: useId(), subtitle: useId(), how: useId(), howError: useId(), date: useId(), recall: useId(), note: useId(), message: useId(), reason: useId() };

  // Montée seulement ouverte : une <dialog> fermée de classe « window » (display: flex) resterait affichée.
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    let current = true;
    void vendorReminderDraftAction({ eventId, candidateId }).then((result) => {
      if (current) setData(result);
    });
    return () => {
      current = false;
    };
  }, [eventId, candidateId]);

  // Notée : la fenêtre se ferme, le message de retour offre « Annuler » dix secondes, l'écran se relit.
  useEffect(() => {
    if (!state.saved || !state.reminderId) return;
    const reminderId = state.reminderId;
    const labels = data?.labels;
    onClose();
    router.refresh();
    onSaved?.();
    feedback?.show({
      title: state.saved,
      detail: state.savedDetail,
      ...(labels
        ? {
            action: {
              kind: "undo" as const,
              label: labels.undo ?? "",
              run: async () => {
                const undone = await undoVendorReminderAction({ eventId, reminderId });
                feedback.show(undone.ok ? { title: undone.message } : { tone: "error", title: undone.message });
                router.refresh();
                onSaved?.();
              },
            },
          }
        : {}),
    });
    // Une seule fois par relance notée.
  }, [state]);

  useEffect(() => {
    if (state.channelError) {
      setMissing(true);
      firstChannel.current?.focus();
    }
  }, [state]);

  const label = (key: string) => data?.labels[key] ?? "";
  const message = data ? `${data.subject}\n\n${data.body}` : "";
  const choose = (next: Channel, why: Reason) => {
    setChannel(next);
    setReason(why);
    setMissing(false);
  };
  const copy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(message);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
    choose("email", "copy");
  };
  const dayLabel = (day: string) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00.000Z`));
  const [remindedOn, setRemindedOn] = useState<string | null>(null);
  const on = remindedOn ?? data?.today ?? "";
  const reasonText = reason === "copy" ? label("chosenCopy") : reason === "mail" ? label("chosenMail") : reason === "phone" ? label("chosenPhone") : null;

  return (
    <dialog
      ref={dialog}
      className="window window-short"
      aria-labelledby={ids.title}
      aria-describedby={data ? ids.subtitle : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="window-head">
        <button type="button" className="button-ghost window-back" onClick={onClose}>
          ‹ {t("back")}
        </button>
        <h2 id={ids.title}>{data ? label("title") : vendorName}</h2>
        <button type="button" className="button-ghost window-close" onClick={onClose}>
          {t("close")}
        </button>
      </div>
      {data === undefined ? (
        <p className="meta" role="status">
          {t("loading")}
        </p>
      ) : data === null ? (
        <p role="alert" className="notice notice-error">
          {t("unavailable")}
        </p>
      ) : (
        <form
          action={formAction}
          className="stack"
          noValidate
          onSubmit={(event) => {
            if (!channel) {
              event.preventDefault();
              setMissing(true);
              firstChannel.current?.focus();
            }
          }}
        >
          <p id={ids.subtitle} className="meta">
            {data.subtitle}
          </p>
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="candidateId" value={candidateId} />
          <RequiredLegend text={label("requiredLegend")} />
          <section className="stack vendor-reminder-step" aria-labelledby={`${ids.title}-reach`}>
            <h3 id={`${ids.title}-reach`}>
              <span className="vendor-reminder-number" aria-hidden="true">
                1
              </span>
              {label("reach")}
            </h3>
            {data.contactName || data.phone || data.email ? (
              <p className="vendor-reminder-contact">
                {data.contactName ? <span>{data.contactName}</span> : null}
                {data.phone ? (
                  <a href={`tel:${data.phone.replace(/\s+/g, "")}`} onClick={() => choose("phone", "phone")} aria-label={`${label("callLabel")} ${data.phone}`}>
                    {data.phone}
                  </a>
                ) : null}
                {data.email ? <span>{data.email}</span> : null}
              </p>
            ) : (
              <p className="meta">{label("noContact")}</p>
            )}
            <label htmlFor={ids.message}>{label("messageLabel")}</label>
            <textarea id={ids.message} readOnly rows={8} value={message} aria-describedby={data.missingNote ? `${ids.message}-missing` : undefined} />
            {/* Lot 73f (P10, critère 4) : une variable sans valeur est dite ; le message reste copiable. */}
            {data.missingNote ? (
              <p id={`${ids.message}-missing`} className="meta">
                {data.missingNote}
              </p>
            ) : null}
            <div className="row-wrap">
              <button type="button" className="button-secondary" onClick={() => void copy()}>
                {label("copy")}
              </button>
              {data.email ? (
                <a className="button-link" href={mailtoOf(data.email, data.subject, data.body)} onClick={() => choose("email", "mail")}>
                  {label("openMail")}
                </a>
              ) : null}
            </div>
            <p role="status">
              {copied === "ok" ? label("copied") : copied === "failed" ? label("copyFailed") : ""}
            </p>
            <p className="meta">{label("nothingSent")}</p>
          </section>
          <section className="stack vendor-reminder-step" aria-labelledby={`${ids.title}-note`}>
            <h3 id={`${ids.title}-note`}>
              <span className="vendor-reminder-number" aria-hidden="true">
                2
              </span>
              {label("noteStep")}
            </h3>
            <fieldset className="stack" aria-describedby={[missing ? ids.howError : null, reasonText ? ids.reason : null].filter(Boolean).join(" ") || undefined} aria-invalid={missing || undefined}>
              <legend id={ids.how}>
                {label("how")}
                <RequiredMark />
              </legend>
              <div className="row-wrap">
                {CHANNELS.map((entry, index) => (
                  <label key={entry} className="vendor-reminder-channel">
                    <input ref={index === 0 ? firstChannel : undefined} type="radio" name="channel" value={entry} checked={channel === entry} onChange={() => choose(entry, null)} />
                    {label(`channels.${entry}`)}
                  </label>
                ))}
              </div>
              {reasonText ? (
                <p id={ids.reason} className="meta">
                  {reasonText}
                </p>
              ) : null}
              {missing ? (
                <p id={ids.howError} className="field-error" role="alert">
                  {label("channelMissing")}
                </p>
              ) : null}
            </fieldset>
            <div className="field-row">
              <label htmlFor={ids.date} className="field-fit">
                <span>
                  {label("on")}
                  <RequiredMark />
                </span>
                <input id={ids.date} type="date" name="remindedOn" value={on} max={data.today} required onChange={(event) => setRemindedOn(event.target.value)} />
              </label>
              <label htmlFor={ids.recall} className="field-fit">
                {label("recall")}
                <select id={ids.recall} name="recallDays" defaultValue="3">
                  {RECALLS.map((recall) => (
                    <option key={recall} value={recall}>
                      {recall === "none" || !on ? label(`recallOptions.${recall}`) : `${label(`recallOptions.${recall}`)}, ${dayLabel(addDays(on, Number(recall)))}`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label htmlFor={ids.note}>
              {label("note")}
              <textarea id={ids.note} name="note" rows={3} maxLength={2000} placeholder={label("notePlaceholder")} />
            </label>
            <FreeTextNotice />
          </section>
          {state.error ? (
            <p role="alert" className="notice notice-error">
              {state.error}
            </p>
          ) : null}
          <div className="window-actions">
            <button type="button" className="button-secondary" onClick={onClose}>
              {label("cancel")}
            </button>
            <button type="submit" className="button-primary" disabled={pending}>
              {label("save")}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
