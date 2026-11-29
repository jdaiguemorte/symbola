"use client";

// Lot 63c (BUD-01, BUD-03, BUD-04 ; Q42, maquette M9) — « Budget et prestataires » en un tableau qui
// tient dans la largeur. Lot 65b (M14) : la fenêtre du poste, gardée.
// Lot 73e (PRE-02, BUD-01, BUD-04 ; spécification du lot 73, § 5.5 ; P5, P8, P14 ; page 21 des maquettes
// du lot 68) — sept colonnes : « Poste, prestataire et ses pièces » (le poste ouvre sa fenêtre, le
// prestataire retenu ouvre sa fiche, l'état en mots et en forme, ses pièces, depuis quand il est retenu et
// sa dernière relance), l'action rapide seulement quand il y a à faire (« Ajouter… » : le panneau du 73c ;
// « Relancer… » : la fenêtre partagée), Prévu, Réel (l'écart dessous), Réglé (le reste dessous), Prochaine
// échéance, et un menu « ⋯ » pour le reste (le poste, ses documents en un clic, l'échéancier déplié en
// place, changer ou ne plus retenir, non requis, puis à part « Supprimer le poste… » pour un poste vide).
// Le mot « engagé » quitte l'écran (P14). Les textes de chaque ligne arrivent composés du serveur
// (budget-row-texts.ts) ; sur téléphone, une carte par poste (lot-73e-budget.css), le poste en retard d'un
// paiement en tête.
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { formatAmount, formatCalendarDate, type Locale } from "@symbola/i18n";
import { BudgetLineIcon } from "@/app/budget-line-icon";
import { setVendorPaymentPaidAction } from "@/app/budget/[eventId]/actions";
import { ConfirmDialog } from "@/app/ui/confirm-dialog";
import { TaskPopover, usePopover } from "@/app/ui/task-popover";
import { VendorReminderButton } from "@/app/ui/vendor-reminder-dialog";
import { SlotWindow, type SlotPanel, type SlotRubric } from "./slot-window";
import { removeVendorSlotAction } from "./vendor-slot-actions";
import { phoneOrder, removableRow, type BudgetVendorRow, type BudgetVendorTotals, type RowPayment } from "./budget-vendor-rows";
import type { RowTexts } from "./budget-row-texts";
import { VendorChoice } from "./vendor-choice";

const COLUMNS = 7;

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
}

// Sur téléphone seulement, un montant rond s'écrit sans centimes (« 9 600 € ») : les centimes restent dans
// le texte (lecteurs d'écran, copier-coller), cachés par la feuille de style sous 640 px.
function Amount({ value }: { value: string }) {
  const match = /^(.*?)([.,]00)(\D*)$/.exec(value);
  if (!match) return <>{value}</>;
  return (
    <>
      {match[1]}
      <span className="amount-round-cents">{match[2]}</span>
      {match[3]}
    </>
  );
}

export function BudgetVendorsTable({
  eventId,
  rows,
  totals,
  locale,
  initialSlotId,
  slotPanels,
  signatures,
  catalogHrefs,
  consultationHrefs,
  vendorsAvailable,
  vendorTypes,
  slotVendors,
  texts,
  labels,
  takenOver = false,
}: {
  eventId: string;
  rows: BudgetVendorRow[];
  totals: BudgetVendorTotals;
  locale: Locale;
  // ?poste=<id> : la fenêtre de ce poste s'ouvre d'emblée (liens d'autres écrans, tutoriels).
  initialSlotId: string | null;
  slotPanels: Record<string, SlotPanel>;
  // La comparaison de la fenêtre se relit quand un prestataire du poste change (statut, devis).
  signatures: Record<string, string>;
  // Le carnet filtré pour le poste, et la demande de devis.
  catalogHrefs: Record<string, string>;
  consultationHrefs: Record<string, string>;
  vendorsAvailable: boolean;
  vendorTypes: { id: string; label: string }[];
  slotVendors: Record<string, { id: string; name: string }[]>;
  // Lot 73e : les mots de chaque ligne et du tableau (espace « BudgetTab », réservé au serveur).
  texts: Record<string, RowTexts>;
  labels: Record<string, string>;
  // Lot 71f (C-55, P-06) : un mariage repris dit « non renseigné » au lieu de « — » seul.
  takenOver?: boolean;
}) {
  const t = useTranslations("BudgetVendors");
  const tSheet = useTranslations("TakeoverSheet");
  const tBudget = useTranslations("Budget");
  const [unfolded, setUnfolded] = useState<Set<string>>(new Set());
  // Le poste ouvert, par son identifiant : un poste retiré ferme sa fenêtre, sans en ouvrir un autre.
  const [editingId, setEditingId] = useState<string | null>(initialSlotId && rows.some((row) => row.slotId === initialSlotId) ? initialSlotId : null);
  const [rubric, setRubric] = useState<SlotRubric>("vendors");
  const menu = usePopover();
  const [menuSlotId, setMenuSlotId] = useState<string | null>(null);
  const removeDialogs = useRef<Record<string, HTMLDialogElement | null>>({});
  const menuAnchor = useRef<HTMLElement | null>(null);
  const open = (slotId: string, at: SlotRubric = "vendors") => {
    setRubric(at);
    setEditingId(slotId);
  };
  const editingIndex = editingId ? rows.findIndex((row) => row.slotId === editingId) : -1;
  const editing = editingIndex >= 0 ? editingIndex : null;
  // Un clic sur la ligne ouvre le poste, sauf sur un lien, un bouton ou un champ.
  const onRowClick = (event: MouseEvent<HTMLTableRowElement>, slotId: string) => {
    if ((event.target as HTMLElement).closest("a, button, input, select, textarea, label, dialog, [role='group'], [popover]")) return;
    open(slotId);
  };
  const money = (cents: number) => formatAmount(cents, locale);
  const missing = takenOver ? tSheet("notProvided") : "—";
  const shown = (cents: number | null) => (cents === null ? missing : <Amount value={money(cents)} />);
  const toggle = (slotId: string) => {
    const next = new Set(unfolded);
    if (next.has(slotId)) next.delete(slotId);
    else next.add(slotId);
    setUnfolded(next);
  };
  // Sur téléphone, le poste en retard d'un paiement vient en tête (la feuille de style lit `data-late`) ;
  // l'ordre du budget reste celui du tableau et de la fenêtre.
  const lateFirst = useMemo(() => new Set(phoneOrder(rows).filter((row) => row.late).map((row) => row.slotId)), [rows]);
  const menuRow = rows.find((row) => row.slotId === menuSlotId) ?? null;
  const editingRow = editing !== null ? rows[editing] : undefined;
  const openMenu = (slotId: string, anchor: HTMLElement) => {
    menuAnchor.current = anchor;
    setMenuSlotId(slotId);
    // Le panneau se remplit au rendu suivant, puis s'ouvre sous le bouton.
    requestAnimationFrame(() => menu.open(anchor));
  };

  return (
    <div className="stack">
      <div className="list-table-wrap" role="region" aria-labelledby="budget-vendors-caption" tabIndex={0}>
        <table className="list-table budget-vendors budget-vendors-73e">
          <caption id="budget-vendors-caption" className="sr-only">
            {labels.caption}
          </caption>
          <thead>
            <tr>
              <th scope="col">{labels.columnSlot}</th>
              <th scope="col">
                <span className="sr-only">{labels.columnQuick}</span>
              </th>
              <th scope="col" className="num">
                {labels.columnPlanned}
              </th>
              <th scope="col" className="num">
                {labels.columnActual}
              </th>
              <th scope="col" className="num">
                {labels.columnPaid}
              </th>
              <th scope="col">{labels.columnNext}</th>
              <th scope="col">
                <span className="sr-only">{labels.columnMenu}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const words = texts[row.slotId];
              const unfoldedRow = unfolded.has(row.slotId);
              const scheduleId = `echeancier-${row.slotId}`;
              const quick = row.quickAction;
              return (
                <Fragment key={row.slotId}>
                  <tr className="budget-vendor-row" data-late={lateFirst.has(row.slotId) || undefined} onClick={(event) => onRowClick(event, row.slotId)}>
                    <th scope="row">
                      <div className="budget-vendor-head">
                        <span className="line-cell">
                          <BudgetLineIcon icon={row.icon} label={row.label} decorative />
                          <button type="button" className="link-button" onClick={() => open(row.slotId)} aria-haspopup="dialog">
                            {row.label}
                          </button>
                        </span>
                      </div>
                      <div className="budget-vendor-who">
                        {words?.vendors.map((vendor) => (
                          <div key={vendor.candidateId} className="budget-vendor-entry">
                            <span className="budget-vendor-name-line">
                              {vendor.href ? (
                                <a href={vendor.href} className="budget-vendor-name">
                                  {vendor.name}
                                </a>
                              ) : (
                                <span className="budget-vendor-name">{vendor.name}</span>
                              )}
                              {vendor.state.text ? (
                                <span className={vendor.state.signed ? "budget-state budget-state-signed" : "budget-state"} data-contract={vendor.state.signed ? "signed" : vendor.state.attention ? "unsigned" : "unknown"}>
                                  {vendor.state.signed ? <span aria-hidden="true">✓ </span> : null}
                                  {vendor.state.text}
                                </span>
                              ) : null}
                            </span>
                            {vendor.documents || vendor.followUp ? (
                              <span className="budget-vendor-facts">
                                {vendor.documents ? (
                                  <span className="book-documents" data-tone={vendor.documents.tone}>
                                    {vendor.documents.icon ? <span aria-hidden="true">{vendor.documents.icon} </span> : null}
                                    {vendor.documents.text}
                                  </span>
                                ) : null}
                                {vendor.followUp ? <span className="meta">{vendor.followUp}</span> : null}
                              </span>
                            ) : null}
                          </div>
                        ))}
                        {words?.choice ? (
                          <span className="budget-state" data-stage={row.stage}>
                            {words.choice}
                          </span>
                        ) : null}
                      </div>
                    </th>
                    <td className="budget-quick">
                      {quick?.kind === "remind" ? (
                        <VendorReminderButton eventId={eventId} candidateId={quick.candidateId} vendorName={quick.vendorName} />
                      ) : quick?.kind === "add" ? (
                        vendorsAvailable ? (
                          <VendorChoice eventId={eventId} slotId={row.slotId} slotLabel={row.label} catalogHref={catalogHrefs[row.slotId] ?? "/prestataires"} vendorTypes={vendorTypes} label={labels.quickAdd} />
                        ) : (
                          <button type="button" className="button-secondary" onClick={() => open(row.slotId)} aria-haspopup="dialog" aria-label={fill(labels.quickAddFor ?? "", { slot: row.label })}>
                            {labels.quickAdd}
                          </button>
                        )
                      ) : null}
                    </td>
                    <td className="num" data-label={labels.columnPlanned}>
                      {shown(row.plannedCents)}
                    </td>
                    <td className="num" data-label={labels.columnActual}>
                      <span className="budget-amount">{shown(row.actualCents)}</span>
                      {words?.variance ? (
                        <span className={row.varianceCents !== null && row.varianceCents > 0 ? "budget-under text-attention" : "budget-under"}>
                          <span className="sr-only">{labels.varianceSr} </span>
                          {words.variance}
                        </span>
                      ) : null}
                    </td>
                    <td className="num" data-label={labels.columnPaid}>
                      <span className="budget-amount">
                        <Amount value={money(row.paidCents)} />
                      </span>
                      {words?.remaining ? <span className="budget-under">{words.remaining}</span> : null}
                    </td>
                    {/* Sur téléphone seulement, le reste en quatrième montant libellé. */}
                    <td className="num budget-phone-remaining" data-label={labels.remainingShort}>
                      {row.remainingCents === null ? missing : <Amount value={money(row.remainingCents)} />}
                    </td>
                    <td className="budget-next-cell" data-label={labels.columnNext}>
                      {words?.next ? (
                        <span className="budget-next">
                          <span>{words.next.label}</span>
                          <span className={words.next.late ? "budget-under text-overdue" : "budget-under"}>
                            {words.next.when}
                            {words.next.late ? (
                              <span className="budget-late">
                                {" · "}
                                <span aria-hidden="true">! </span>
                                {labels.late}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      ) : words?.settled ? (
                        <span className="budget-settled">{labels.settled}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="actions">
                      <button
                        type="button"
                        className="task-menu-button"
                        aria-haspopup="menu"
                        aria-expanded={menuSlotId === row.slotId || undefined}
                        aria-label={fill(labels.menuFor ?? "", { slot: row.label })}
                        onClick={(event) => openMenu(row.slotId, event.currentTarget)}
                      >
                        <span aria-hidden="true">⋯</span>
                      </button>
                      {removableRow(row) ? (
                        <RemoveSlotDialog
                          register={(element) => {
                            removeDialogs.current[row.slotId] = element;
                          }}
                          onClosed={() => menuAnchor.current?.focus()}
                          eventId={eventId}
                          slotId={row.slotId}
                          slotLabel={row.label}
                          trigger={labels.remove ?? ""}
                        />
                      ) : null}
                    </td>
                  </tr>
                  {unfoldedRow ? (
                    <tr className="budget-vendor-schedule">
                      <td colSpan={COLUMNS}>
                        <section id={scheduleId} aria-label={t("scheduleOf", { slot: row.label })} className="stack">
                          {row.lines.length === 0 ? <p className="meta">{t("scheduleNeedsLine")}</p> : null}
                          {row.lines.length > 0 && row.payments.length === 0 ? <p className="meta">{t("scheduleEmpty")}</p> : null}
                          {row.payments.length > 0 ? <ScheduleList eventId={eventId} payments={row.payments} showLine={row.lines.length > 1} locale={locale} /> : null}
                          <div className="row-wrap">
                            {row.lines.length > 0 ? (
                              <button type="button" className="link-button" onClick={() => open(row.slotId, "schedule")} aria-haspopup="dialog">
                                {t("addPayment")}
                                <span className="sr-only"> {t("chooseFor", { slot: row.label })}</span>
                              </button>
                            ) : null}
                            <button type="button" className="button-ghost" aria-controls={scheduleId} aria-expanded="true" onClick={() => toggle(row.slotId)}>
                              {labels.hideSchedule}
                              <span className="sr-only"> — {row.label}</span>
                            </button>
                          </div>
                        </section>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{labels.total}</th>
              <td />
              <td className="num" data-label={labels.columnPlanned}>
                {money(totals.plannedCents)}
              </td>
              <td className="num" data-label={labels.columnActual}>
                {money(totals.actualCents)}
              </td>
              <td className="num" data-label={labels.columnPaid}>
                {money(totals.paidCents)}
              </td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="meta">{labels.legend}</p>
      <TaskPopover handle={menu} label={menuRow ? fill(labels.menuFor ?? "", { slot: menuRow.label }) : (labels.columnMenu ?? "")} className="task-menu">
        {menuRow ? (
          <RowMenu
            row={menuRow}
            eventId={eventId}
            labels={labels}
            documentKind={(kind) => tBudget(`documentKind.${kind}`)}
            unfolded={unfolded.has(menuRow.slotId)}
            onChoose={(choice) => {
              menu.close();
              if (choice === "schedule") toggle(menuRow.slotId);
              else if (choice === "remove") removeDialogs.current[menuRow.slotId]?.showModal();
              else open(menuRow.slotId, choice);
            }}
            onClose={() => menu.close()}
          />
        ) : null}
      </TaskPopover>
      {editingRow && editing !== null ? (
        <SlotWindow
          key={editingRow.slotId}
          eventId={eventId}
          row={editingRow}
          index={editing}
          count={rows.length}
          nextLabel={rows[editing + 1]?.label ?? null}
          vendors={slotVendors[editingRow.slotId] ?? []}
          locale={locale}
          rubric={rubric}
          onRubric={setRubric}
          panel={slotPanels[editingRow.slotId]}
          vendorsAvailable={vendorsAvailable}
          vendorTypes={vendorTypes}
          catalogHref={catalogHrefs[editingRow.slotId] ?? "/prestataires"}
          candidatesSignature={signatures[editingRow.slotId] ?? ""}
          consultationHref={consultationHrefs[editingRow.slotId] ?? "#"}
          onClose={() => setEditingId(null)}
          onMove={(step) => setEditingId(rows[editing + step]?.slotId ?? null)}
        />
      ) : null}
    </div>
  );
}

// Lot 65g : « Supprimer le poste… » d'un poste vide, après confirmation ; ouvert depuis le menu « ⋯ ».
function RemoveSlotDialog({ register, onClosed, eventId, slotId, slotLabel, trigger }: { register: (element: HTMLDialogElement | null) => void; onClosed: () => void; eventId: string; slotId: string; slotLabel: string; trigger: string }) {
  const t = useTranslations("BudgetVendors");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    register(ref.current);
    return () => register(null);
  }, [register]);
  return (
    <ConfirmDialog
      hideTrigger
      dialogRef={ref}
      onClosed={onClosed}
      trigger={trigger}
      triggerLabel={t("removeSlotFor", { slot: slotLabel })}
      title={t("removeSlotTitle", { slot: slotLabel })}
      body={t("removeSlotBody")}
      confirmLabel={t("removeSlotConfirm")}
      keepLabel={t("removeSlotCancel")}
      action={removeVendorSlotAction}
      fields={{ eventId, vendorSlotId: slotId }}
    />
  );
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]:not([aria-disabled='true'])")];
  const index = items.indexOf(document.activeElement as HTMLElement);
  items[(index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  event.preventDefault();
}

// Le menu « ⋯ » d'une ligne (critère 4) : les documents du poste s'ouvrent d'un clic (BUD-04),
// l'échéancier se déplie en place, « Supprimer le poste… » n'est offert que pour un poste vide.
function RowMenu({
  row,
  eventId,
  labels,
  documentKind,
  unfolded,
  onChoose,
  onClose,
}: {
  row: BudgetVendorRow;
  eventId: string;
  labels: Record<string, string>;
  documentKind: (kind: string) => string;
  unfolded: boolean;
  onChoose: (choice: SlotRubric | "schedule" | "remove") => void;
  onClose: () => void;
}) {
  const retained = row.retained.length > 0;
  return (
    <div role="menu" aria-label={fill(labels.menuFor ?? "", { slot: row.label })} onKeyDown={moveFocus}>
      <button type="button" role="menuitem" data-autofocus onClick={() => onChoose("vendors")}>
        <span>{labels.openSlot}</span>
      </button>
      <div role="group" aria-label={labels.documents} className="budget-menu-documents">
        <span className="task-menu-hint" aria-hidden="true">
          {labels.documents}
        </span>
        {row.attachments.length > 0 ? (
          row.attachments.map((attachment) => (
            <a key={attachment.id} role="menuitem" href={`/budget/${eventId}/devis/${attachment.id}`} target="_blank" rel="noopener noreferrer" onClick={onClose}>
              <span>{documentKind(attachment.kind)}</span>
              <span className="task-menu-hint">{labels.documentOpens}</span>
            </a>
          ))
        ) : (
          <span className="task-menu-hint budget-menu-empty">{labels.documentsEmpty}</span>
        )}
      </div>
      <button type="button" role="menuitem" onClick={() => onChoose("schedule")}>
        <span>{unfolded ? labels.hideSchedule : labels.showSchedule}</span>
      </button>
      {retained ? (
        <>
          <button type="button" role="menuitem" onClick={() => onChoose("vendors")}>
            <span>{labels.change}</span>
          </button>
          <button type="button" role="menuitem" onClick={() => onChoose("vendors")}>
            <span>{labels.release}</span>
          </button>
        </>
      ) : null}
      <button type="button" role="menuitem" onClick={() => onChoose("settings")}>
        <span>{labels.setNotRequired}</span>
        <span className="task-menu-hint">{labels.setNotRequiredHint}</span>
      </button>
      {removableRow(row) ? (
        <>
          <hr className="task-menu-separator" />
          <button type="button" role="menuitem" className="task-menu-danger" onClick={() => onChoose("remove")}>
            <span>{labels.remove}</span>
            <span className="task-menu-hint">{labels.removeHint}</span>
          </button>
        </>
      ) : null}
    </div>
  );
}

// L'échéancier d'un poste, déplié sous sa ligne : chaque échéance, sa date et « Marquer payée » (à la
// date du jour) ; le reste (montant, payeur, remise le jour J) se règle dans la fenêtre.
function ScheduleList({ eventId, payments, showLine, locale }: { eventId: string; payments: RowPayment[]; showLine: boolean; locale: Locale }) {
  const t = useTranslations("BudgetVendors");
  const tBudget = useTranslations("Budget");
  const today = new Date().toISOString().slice(0, 10);
  return (
    <ul className="item-list budget-schedule">
      {payments.map((payment) => (
        <li key={payment.id}>
          <span>
            <strong>{payment.label}</strong>
            {showLine ? <span className="meta"> · {payment.lineLabel}</span> : null} — {formatAmount(payment.amountCents, locale)}
            {payment.percentageBasisPoints !== null ? ` (${tBudget("paymentPercent", { percent: payment.percentageBasisPoints / 100 })})` : ""}
          </span>
          {payment.status === "paid" ? (
            <span className="badge badge-sauge">{tBudget("paymentPaid", { date: formatCalendarDate(payment.paidOn!, locale) })}</span>
          ) : (
            <span className="row-wrap">
              <span className={payment.late ? "text-overdue" : undefined}>{tBudget(payment.late ? "paymentOverdue" : "paymentDue", { date: formatCalendarDate(payment.dueOn, locale) })}</span>
              <form action={setVendorPaymentPaidAction} className="inline-form">
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="paymentId" value={payment.id} />
                <input type="hidden" name="paidOn" value={today} />
                <button type="submit" className="button-secondary">
                  {t("markPaid")}
                  <span className="sr-only"> {payment.label}</span>
                </button>
              </form>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
