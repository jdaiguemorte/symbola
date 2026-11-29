import { bankToVerifyCandidates } from "@/lib/vendors/bank-checks";
import { PlannerFeeLine } from "@/app/budget/[eventId]/planner-fee-line";
import { ClientCommissions } from "./client-commissions";
import { appDatabase } from "@symbola/db/client";
import { getOrganizationContact } from "@/modules/hub/service";
import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { formatAmount, formatCalendarDate, formatDateTime, formatMonth, parisToday, type Locale } from "@symbola/i18n";
import { ScreenHelp } from "@/app/screen-help";
import { getLinkEventView, getLinkVendorOptions, LinkAccessDeniedError, listLinkDecisions, listLinkOptionFeedback, listLinkSharedDocuments, markLinkProgramSeen, monthKey, type EventDecision, type EventTask, type LinkAccess } from "@/modules/events/service";
import { getLinkBudgetView, getLinkPayerShare, LinkBudgetAccessDeniedError, listLinkPayers } from "@/modules/budget/service";
import { listClientQuoteOptions, listClientQuotesToSign, listEventInvoices, listEventProposals } from "@/modules/quotes/service";
import { listUpcomingAppointmentsForPerson } from "@/modules/appointments/service";
import { isBudgetModuleEnabled } from "@/app/budget/module-access";
import { isQuotesModuleEnabled } from "@/app/devis/module-access";
import { isEventsModuleEnabled } from "@/app/events/module-access";
import { ClientBudget } from "./client-budget";
import { ClientQuotes } from "./client-quotes";
import { ClientQuoteOptionsForm } from "./client-quote-options";
import { ClientVendorOptions } from "./client-vendor-options";
import { LinkPrivacyNotice } from "./link-privacy-notice";
import { SharedDocuments } from "./shared-documents";
import { ClientDecisions } from "./client-decisions";
import { decisionLabel } from "./decision-label";
import { declarablePaymentMethods } from "./payment-methods";
import { countdown, nextActions, progress } from "./portal-home";
import { closeLinkSessionAction, toggleLinkTaskAction } from "./actions";
import { guestsRubricOpen } from "./invites/access";
import { questionnairesRubricOpen } from "./questionnaires/access";
import { messagesRubricOpen } from "./messages/access";
import { isGuestsAvailable } from "@/app/events/[id]/invites/access";
import { FloorplanLinkEntry } from "@/app/plans-de-salle/link-entry";

// PRD-EVT-06, lot 26a (UX-11, POR-01, POR-10 ; ADR 0053) — le portail d'un tiers,
// ouvert par son lien personnel, sans compte. Il ne montre que les rubriques que
// la planner a ouvertes à ce lien (rien par défaut) ; chaque service relit
// l'accès du lien. Programme en variante « mariés », jamais de note interne.
// Lot 27a (POR-02, POR-05, POR-09) : accueil (compte à rebours, avancement, trois
// prochaines actions), budget en trois chiffres et échéances. Le même rendu sert
// l'aperçu « vu par » de la planner (preview) : actions inactives, fichiers
// fermés, aucune trace sur le lien.
export async function PortalContent({ access, preview = false, banner }: { access: LinkAccess; preview?: boolean; banner?: ReactNode }) {
  const { organizationId, linkId } = access;
  const t = await getTranslations("ClientSpace");
  const tLink = await getTranslations("LinkPortal");
  // Lot 71e (R13) : une fin attendue d'un programme repris.
  const tGaps = await getTranslations("ProgramGaps");
  const tEvents = await getTranslations("Events");
  const tHelp = await getTranslations("Help");
  const locale = (await getLocale()) as Locale;

  // Dégradation propre (CLAUDE.md § 2.2) : module désactivé = « indisponible ».
  if (!(await isEventsModuleEnabled(organizationId))) {
    return (
      <main className="portal">
        {banner}
        <h1>{t("title")}</h1>
        <p>{t("unavailable")}</p>
        <LinkPrivacyNotice organizationId={organizationId} />
      </main>
    );
  }

  let view;
  try {
    view = await getLinkEventView(organizationId, linkId);
  } catch (error) {
    if (error instanceof LinkAccessDeniedError) redirect("/lien");
    throw error;
  }
  const rubrics = access.rights.rubrics;
  const guestsOpen = !preview && guestsRubricOpen(access) && (await isGuestsAvailable(organizationId));
  const today = parisToday();
  // Lot 37b (CHR-07 ; D10, D11) : la version diffusée affichée est désormais vue ; jamais depuis
  // l'aperçu « vu par ».
  if (!preview && view.program?.version) await markLinkProgramSeen(organizationId, linkId, view.program.version.number);

  let budget = null;
  if (rubrics.includes("budget") && (await isBudgetModuleEnabled(organizationId))) {
    try {
      budget = await getLinkBudgetView(organizationId, linkId);
    } catch (error) {
      if (!(error instanceof LinkBudgetAccessDeniedError)) throw error;
    }
  }
  const methods = budget ? await declarablePaymentMethods(organizationId) : [];
  // Lot 43 (BUD-06, BUD-11 ; D8, D9) : la part d'un payeur « part seule » ; le réglage des payeurs, pour
  // un des mariés ; le calendrier des sorties d'argent.
  const share = budget?.scope === "share" ? ((await getLinkPayerShare(organizationId, linkId))?.share ?? null) : null;
  let canSetPayers = false;
  if (budget && !preview) {
    try {
      canSetPayers = (await listLinkPayers(organizationId, linkId)).length > 0;
    } catch (error) {
      if (!(error instanceof LinkBudgetAccessDeniedError)) throw error;
    }
  }
  // DEV-02 : devis à signer, reconnus par l'e-mail du lien.
  const quotesEnabled = rubrics.includes("quotes") && (await isQuotesModuleEnabled(organizationId));
  const quotesToSign = quotesEnabled ? await listClientQuotesToSign(organizationId, access.eventId, access.email) : [];
  // Lot 31a (FAC-01, D2 ; SC-02 étape 5) : options des devis envoyés, à cocher avant de signer.
  const quoteOptions = quotesEnabled && access.audience === "client" ? await listClientQuoteOptions(organizationId, access.eventId) : [];
  // Lot 43 (FAC-02, D3) : chaque proposition envoyée se lit en page web (version courante).
  const proposals = quotesEnabled && access.audience === "client" ? await listEventProposals(organizationId, access.eventId) : [];
  let vendorOptions: Awaited<ReturnType<typeof getLinkVendorOptions>> = [];
  if (rubrics.includes("vendor_options")) {
    try {
      vendorOptions = await getLinkVendorOptions(organizationId, linkId);
    } catch (error) {
      if (!(error instanceof LinkAccessDeniedError)) throw error;
    }
  }

  // Lot 27b (POR-03, D10) : décisions de ses rubriques (options, budget, programme).
  let decisions: EventDecision[] = [];
  // Lot 47 (PRE-09, D7) : les avis de ce lien sur les options proposées.
  let optionFeedback: Awaited<ReturnType<typeof listLinkOptionFeedback>> = [];
  if (rubrics.some((rubric) => rubric === "vendor_options" || rubric === "budget" || rubric === "program")) {
    try {
      decisions = await listLinkDecisions(organizationId, linkId);
      if (decisions.some((decision) => decision.kind === "option" && decision.status === "pending")) optionFeedback = await listLinkOptionFeedback(organizationId, linkId);
    } catch (error) {
      if (!(error instanceof LinkAccessDeniedError)) throw error;
    }
  }
  const tDecisions = await getTranslations("Decisions");

  // Lot 37a (POR-04, POR-10, D6) : les documents partagés avec les clients (rien par défaut), et
  // d'office les factures et avoirs émis pour l'évènement, qui leur sont adressés.
  let sharedDocuments: Awaited<ReturnType<typeof listLinkSharedDocuments>> = [];
  try {
    sharedDocuments = await listLinkSharedDocuments(organizationId, linkId);
  } catch (error) {
    if (!(error instanceof LinkAccessDeniedError)) throw error;
  }
  const invoices = (await isQuotesModuleEnabled(organizationId)) ? await listEventInvoices(organizationId, access.eventId) : [];
  const hasDocuments = sharedDocuments.length > 0 || invoices.length > 0;
  // Lot 46 (POR-02, POR-10) : les prochains rendez-vous de l'évènement auxquels la personne du lien
  // participe (reconnue par son adresse e-mail), seulement les siens ; rien si le module est fermé.
  const upcomingAppointments = access.audience === "client" ? await listUpcomingAppointmentsForPerson(organizationId, access.eventId, access.email) : [];

  const tasksByMonth = new Map<string, EventTask[]>();
  for (const task of view.tasks ?? []) {
    const key = monthKey(task.dueDate);
    tasksByMonth.set(key, [...(tasksByMonth.get(key) ?? []), task]);
  }
  const nothingShared = rubrics.length === 0 && !hasDocuments;
  const until = countdown(view.event.eventDate, today);
  const done = view.tasks ? progress(view.tasks) : null;
  const actions = nextActions({ tasks: view.tasks, quotes: quotesToSign, payments: budget?.payments ?? null, decisions, today });
  const sections = [
    decisions.length > 0 ? ["decisions", tLink("navDecisions")] : null,
    view.tasks ? ["taches", tLink("navTasks")] : null,
    view.program ? ["programme", tLink("navProgram")] : null,
    vendorOptions.length > 0 ? ["options", tLink("navOptions")] : null,
    budget ? ["budget", tLink("navBudget")] : null,
    quotesToSign.length > 0 || quoteOptions.length > 0 || proposals.length > 0 ? ["devis", tLink("navQuotes")] : null,
    hasDocuments ? ["documents", tLink("navDocuments")] : null,
  ].filter((entry): entry is [string, string] => entry !== null);

  const taskToggle = (task: Pick<EventTask, "id" | "label" | "done">) => (
    <form action={preview ? undefined : toggleLinkTaskAction}>
      <input type="hidden" name="taskId" value={task.id} />
      <input type="hidden" name="done" value={task.done ? "false" : "true"} />
      <button type="submit" disabled={preview}>
        {task.done ? tEvents("markTaskUndone", { label: task.label }) : tEvents("markTaskDone", { label: task.label })}
      </button>
    </form>
  );

  return (
    <main className="portal">
      {banner}
      <p className="muted">{tLink("greeting", { name: access.personName })}</p>
      <h1>{view.event.clients.map((client) => client.firstName).join(" & ")}</h1>
      <ScreenHelp helpKey="clientEvent" title={tHelp("clientEvent.title")} body={tHelp("clientEvent.body")} />
      {/* Lot 49 (INV-02, D5) : la rubrique « Invités », si la planner l'a ouverte à ce lien. */}
      {guestsOpen ? (
        <p>
          <Link href="/portail/invites">{tLink("guestsLink")}</Link>
        </p>
      ) : null}
      {/* Lot 55 (POR-06, POR-10) : la rubrique « Messages », si la planner l'a ouverte à ce lien. */}
      {!preview && messagesRubricOpen(access) ? (
        <p>
          <Link href="/portail/messages">{tLink("messagesLink")}</Link>
        </p>
      ) : null}
      {/* Lot 45 (POR-07, D6) : la rubrique « Questionnaires », ouverte à l'envoi d'un questionnaire. */}
      {!preview && questionnairesRubricOpen(access) ? (
        <p>
          <Link href="/portail/questionnaires">{tLink("questionnairesLink")}</Link>
        </p>
      ) : null}

      {/* Lot 60 (L60-PLA-05, POR-10) : la rubrique « Plan de salle », si la planner l'a ouverte. */}
      <FloorplanLinkEntry access={access} audience="client" preview={preview} />

      {/* POR-02 : accueil, avant les rubriques. */}
      <section aria-labelledby="portal-home-title" className="portal-home">
        <h2 id="portal-home-title" className="sr-only">
          {tLink("homeTitle")}
        </h2>
        <p>
          {tEvents("eventDate")} : {view.event.eventDate ? formatCalendarDate(view.event.eventDate, locale) : t("dateUnset")}
          {until.kind === "days" ? ` — ${tLink("countdownDays", { days: until.days })}` : ""}
          {until.kind === "tomorrow" ? ` — ${tLink("countdownTomorrow")}` : ""}
          {until.kind === "today" ? ` — ${tLink("countdownToday")}` : ""}
        </p>
        {done && done.total > 0 ? (
          <p className="portal-progress">
            <label htmlFor="portal-progress">{tLink("progressLabel", { done: done.done, total: done.total })}</label>
            <progress id="portal-progress" value={done.done} max={done.total} />
          </p>
        ) : null}
        {nothingShared ? (
          <p>{tLink("nothingShared")}</p>
        ) : (
          <>
            <h3>{tLink("nextActionsTitle")}</h3>
            {actions.length === 0 ? <p>{tLink("nothingToDo")}</p> : null}
            <ol className="next-actions">
              {actions.map((action) => (
                <li key={`${action.kind}-${action.id}`} className="card">
                  {action.kind === "task" ? (
                    <>
                      <p>
                        <strong>{action.label}</strong>
                      </p>
                      <p className={action.overdue ? "text-overdue" : "muted"}>
                        {action.overdue ? tLink("actionOverdue", { date: formatCalendarDate(action.dueDate, locale) }) : tLink("actionBefore", { date: formatCalendarDate(action.dueDate, locale) })}
                      </p>
                      {taskToggle({ id: action.id, label: action.label, done: false })}
                    </>
                  ) : null}
                  {action.kind === "payment" ? (
                    <>
                      <p>
                        <strong>{tLink("actionPayment", { label: [action.slotLabel, action.vendorName, action.label].filter(Boolean).join(" — "), amount: formatAmount(action.amountCents, locale) })}</strong>
                      </p>
                      <p className={action.overdue ? "text-overdue" : "muted"}>
                        {action.overdue ? tLink("actionOverdue", { date: formatCalendarDate(action.dueDate, locale) }) : tLink("actionBefore", { date: formatCalendarDate(action.dueDate, locale) })}
                      </p>
                      <a href="#echeances">{tLink("actionGoPayment")}</a>
                    </>
                  ) : null}
                  {action.kind === "decision" ? (
                    <>
                      <p>
                        <strong>{decisionLabel(tDecisions, action.decision, locale)}</strong>
                      </p>
                      {action.dueDate ? (
                        <p className={action.overdue ? "text-overdue" : "muted"}>
                          {action.overdue ? tLink("actionOverdue", { date: formatCalendarDate(action.dueDate, locale) }) : tLink("actionBefore", { date: formatCalendarDate(action.dueDate, locale) })}
                        </p>
                      ) : null}
                      <a href="#decisions">{tLink("actionGoDecision")}</a>
                    </>
                  ) : null}
                  {action.kind === "quote" ? (
                    <>
                      <p>
                        <strong>{tLink("actionQuote", { number: action.number, version: action.version })}</strong>
                      </p>
                      <a href="#devis">{tLink("actionGoQuote")}</a>
                    </>
                  ) : null}
                </li>
              ))}
            </ol>
          </>
        )}
        {upcomingAppointments.length > 0 ? (
          <>
            <h3>{tLink("appointmentsTitle")}</h3>
            <ul className="portal-appointments">
              {upcomingAppointments.map((appointment) => (
                <li key={appointment.id}>
                  <strong>{appointment.typeName}</strong> — {formatDateTime(new Date(appointment.startsAt), locale)}
                  {appointment.locationKind === "place" && appointment.location ? ` · ${appointment.location}` : ""}
                  {appointment.locationKind === "video" ? ` · ${tLink("appointmentVideo")}` : ""}
                  {appointment.locationKind === "phone" ? ` · ${tLink("appointmentPhone")}` : ""}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {sections.length > 1 ? (
          <nav aria-label={tLink("contentsLabel")} className="portal-contents">
            <ul>
              {sections.map(([anchor, label]) => (
                <li key={anchor}>
                  <a href={`#${anchor}`}>{label}</a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </section>

      {decisions.length > 0 ? <ClientDecisions decisions={decisions} locale={locale} preview={preview} feedback={optionFeedback} plannerName={decisions.some((decision) => decision.kind === "option") ? (await getOrganizationContact(appDatabase(), organizationId)).name : ""} /> : null}

      {view.tasks ? (
        <section aria-labelledby="portal-tasks-title" id="taches">
          <h2 id="portal-tasks-title">{tEvents("tasksTitle")}</h2>
          {view.tasks.length === 0 ? <p>{tEvents("noTasks")}</p> : null}
          {[...tasksByMonth.entries()].map(([month, monthTasks]) => (
            <section key={month} aria-labelledby={`client-tasks-${month}`}>
              <h3 id={`client-tasks-${month}`}>{formatMonth(`${month}-01`, locale)}</h3>
              <ul>
                {monthTasks.map((task) => (
                  <li key={task.id}>
                    <strong className={task.done ? "line-through" : undefined}>{task.label}</strong>
                    {" — "}
                    {formatCalendarDate(task.dueDate, locale)}
                    {" — "}
                    {task.responsible === "clients" ? t("responsibleYou") : task.responsible === "vendor" ? t("responsibleVendor") : t("responsiblePlanner")}
                    {task.done ? ` — ${tEvents("taskDone")}` : ""}
                    {task.responsible === "clients" ? taskToggle(task) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      ) : null}

      {view.program ? (
        <section aria-labelledby="portal-program-title" id="programme">
          <h2 id="portal-program-title">{tEvents("programTitle")}</h2>
          {/* Lot 37b (CHR-07 ; D10, D11) : la dernière version diffusée, avec son numéro. */}
          {view.program.version ? (
            <>
              {view.program.isNew ? (
                <p role="status" className="badge-warning">
                  {t("programNew", { number: view.program.version.number, date: formatDateTime(new Date(view.program.version.publishedAt), locale) })}
                </p>
              ) : null}
              <p className="muted">{t("programVersion", { number: view.program.version.number, date: formatDateTime(new Date(view.program.version.publishedAt), locale) })}</p>
              <p>{preview ? <span>{t("downloadProgram")}</span> : <a href="/portail/programme/pdf" download>{t("downloadProgram")}</a>}</p>
            </>
          ) : (
            <p>{t("programNotPublished")}</p>
          )}
          {view.program.items.length > 0 ? (
            <ul aria-label={tEvents("programTitle")}>
              {view.program.items.map((item) => (
                <li key={item.id}>
                  <strong>
                    {item.endTime ? `${item.startTime} – ${item.endTime}` : item.endPending ? `${item.startTime} · ${tGaps("endPending")}` : item.startTime} — {item.label}
                  </strong>
                  {item.location ? ` — ${item.location}` : ""}
                  {item.participants.length > 0 ? ` — ${tEvents("programParticipants")} : ${item.participants.map((participant) => participant.label).join(", ")}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {vendorOptions.length > 0 ? (
        <div id="options">
          <ClientVendorOptions groups={vendorOptions} locale={locale} preview={preview} ribHidden={await bankToVerifyCandidates(access.organizationId, access.eventId)} />
        </div>
      ) : null}

      {budget ? (
        <section aria-labelledby="client-budget-title" id="budget">
          <h2 id="client-budget-title">{t("budgetTitle")}</h2>
          <ClientBudget view={budget} locale={locale} methods={methods} today={today} preview={preview} share={share} />
          {/* Lot 48b (BUD-08) : les honoraires de la planner, à part du budget de l'évènement. */}
          <PlannerFeeLine organizationId={organizationId} eventId={access.eventId} locale={locale} />
          <p>
            {preview ? <span>{tLink("cashCalendarLink")}</span> : <a href="/portail/calendrier">{tLink("cashCalendarLink")}</a>}
            {canSetPayers ? (
              <>
                {" · "}
                <a href="/portail/payeurs">{tLink("payersLink")}</a>
              </>
            ) : null}
          </p>
        </section>
      ) : null}

      {quotesToSign.length > 0 || quoteOptions.length > 0 || proposals.length > 0 ? (
        <div id="devis">
          {proposals.length > 0 ? (
            <section aria-labelledby="client-proposals-title">
              <h2 id="client-proposals-title">{tLink("proposalsTitle")}</h2>
              <ul>
                {proposals.map((proposal) => (
                  <li key={proposal.versionId}>
                    {preview ? (
                      <span>{tLink("proposalLink", { number: proposal.number, version: proposal.version })}</span>
                    ) : (
                      <a href={`/portail/proposition/${proposal.versionId}`}>{tLink("proposalLink", { number: proposal.number, version: proposal.version })}</a>
                    )}
                    {proposal.status === "open" && proposal.validUntil ? ` — ${tLink("proposalValidUntil", { date: formatCalendarDate(proposal.validUntil, locale) })}` : ""}
                    {proposal.status !== "open" ? ` — ${tLink(`proposalStatus.${proposal.status}`)}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {quoteOptions.length > 0 ? (
            <section aria-labelledby="client-options-title">
              <h2 id="client-options-title">{t("optionsTitle")}</h2>
              <p>{t("optionsHint")}</p>
              {quoteOptions.map((quote) => (
                <ClientQuoteOptionsForm key={quote.quoteId} quote={quote} preview={preview} />
              ))}
            </section>
          ) : null}
          {quotesToSign.length > 0 ? <ClientQuotes quotes={quotesToSign} locale={locale} preview={preview} /> : null}
        </div>
      ) : null}
      {/* Lot 48b (PRE-07, D6) : commissions de la planner, affichées d'office à un particulier, même sans
          devis à signer. */}
      {quotesEnabled && access.audience === "client" ? <ClientCommissions organizationId={organizationId} eventId={access.eventId} locale={locale} /> : null}

      {hasDocuments ? <SharedDocuments documents={sharedDocuments} basePath="/portail/documents" invoices={invoices} locale={locale} preview={preview} headingId="portal-documents-title" /> : null}

      <p className="muted">{tLink("validUntil", { date: formatCalendarDate(access.expiresOn, locale) })}</p>
      <form action={preview ? undefined : closeLinkSessionAction}>
        <button type="submit" disabled={preview}>
          {tLink("closeSession")}
        </button>
      </form>
      <LinkPrivacyNotice organizationId={organizationId} />
    </main>
  );
}
