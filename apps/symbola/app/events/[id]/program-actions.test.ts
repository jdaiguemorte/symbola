// Lot 72g (CHR-06, SEC-12, SEC-13 ; tests d'abus du § 5.7) — « Décaler tout le programme… » et « Retirer »
// passent par des actions serveur qui revérifient tout : une personne venue par un lien de prestataire (ou
// de client) n'a pas de session de planner et ne décale ni ne retire rien ; un moment qui n'est pas de ce
// mariage, ou un mariage d'une autre organisation, est refusé sans que le service soit appelé pour lui.
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ current: { status: "anonymous" } as unknown }));
const service = vi.hoisted(() => ({
  getEventProgram: vi.fn(),
  removeProgramItem: vi.fn(),
  restoreProgramItem: vi.fn(),
  shiftProgramItems: vi.fn(),
}));

vi.mock("@/lib/auth-context", () => ({ getPlannerAuthContext: async () => auth.current }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("../module-access", () => ({ isEventsModuleEnabled: async () => true, isValidId: (value: string) => /^[0-9a-f-]{36}$/.test(value) }));
vi.mock("./programme/render-program-pdf", () => ({ renderRecipientProgramPdf: vi.fn() }));
vi.mock("@/lib/prepared-emails", () => ({ pendingPreparedEmailIds: vi.fn(), withPreparer: vi.fn() }));
vi.mock("@/modules/hub/service", () => ({ EmailVariableMissingError: class extends Error {}, RecipientsNotConfirmedError: class extends Error {} }));
vi.mock("../../email-errors", () => ({ emailVariableMissingMessage: vi.fn() }));
vi.mock("@symbola/mail", () => ({ MailQuotaExceededError: class extends Error {} }));
vi.mock("@/modules/events/service", () => {
  class EventNotFoundError extends Error {}
  const noop = class extends Error {};
  return {
    ...service,
    EventNotFoundError,
    ProgramItemNotFoundError: noop,
    ProgramParticipantNotFoundError: noop,
    ProgramTemplateNotFoundError: noop,
    TaskLabelRequiredError: noop,
    ProgramItemInvalidError: noop,
    KeyMomentNotFoundError: noop,
    ProgramShiftOutOfDayError: noop,
    ProgramBatchLineError: noop,
    EventArchivedError: noop,
    ProgramGapInvalidError: noop,
    DemoEventRestrictionError: noop,
    ProgramNotifyError: noop,
    ProgramPublishError: noop,
    PROGRAM_BATCH_MAX_LINES: 500,
    applyProgramTemplate: vi.fn(),
    importEventProgram: vi.fn(),
    completeProgramItem: vi.fn(),
    saveProgramItems: vi.fn(),
    notifyProgramVersion: vi.fn(),
    publishEventProgram: vi.fn(),
  };
});

const { removeProgramMomentAction, restoreProgramMomentAction, shiftProgramItemsAction } = await import("./program-actions");
const { EventNotFoundError } = await import("@/modules/events/service");

const eventId = "11111111-1111-4111-8111-111111111111";
const itemId = "22222222-2222-4222-8222-222222222222";
const planner = { status: "authenticated", user: { id: "33333333-3333-4333-8333-333333333333", organizationId: "44444444-4444-4444-8444-444444444444" } };

beforeEach(() => {
  for (const mock of Object.values(service)) mock.mockReset();
  service.restoreProgramItem.mockResolvedValue(true);
});

describe("CHR-06 — Abus : décaler ou retirer un moment du programme (lot 72g)", () => {
  it("un lien de prestataire (aucune session de planner) ne décale ni ne retire rien", async () => {
    auth.current = { status: "anonymous" };
    expect(await shiftProgramItemsAction({ eventId, itemIds: [itemId], minutes: 30 })).toMatchObject({ ok: false });
    expect(await removeProgramMomentAction({ eventId, itemId })).toMatchObject({ ok: false });
    expect(await restoreProgramMomentAction({ eventId, itemId })).toMatchObject({ ok: false });
    expect(service.shiftProgramItems).not.toHaveBeenCalled();
    expect(service.removeProgramItem).not.toHaveBeenCalled();
    expect(service.restoreProgramItem).not.toHaveBeenCalled();
  });

  it("le mariage d'une autre organisation : rien n'est retiré, l'erreur ne dit pas qu'il existe", async () => {
    auth.current = planner;
    service.getEventProgram.mockRejectedValue(new EventNotFoundError());
    expect(await removeProgramMomentAction({ eventId, itemId })).toEqual({ ok: false, error: "programItemNotFound" });
    expect(service.removeProgramItem).not.toHaveBeenCalled();
  });

  it("un moment d'un autre mariage n'est pas retiré par l'adresse de celui-ci", async () => {
    auth.current = planner;
    service.getEventProgram.mockResolvedValue({ items: [{ id: "55555555-5555-4555-8555-555555555555" }], overlaps: [] });
    expect(await removeProgramMomentAction({ eventId, itemId })).toEqual({ ok: false, error: "programItemNotFound" });
    expect(service.removeProgramItem).not.toHaveBeenCalled();
  });

  it("un moment rétabli dans un autre mariage repart à la corbeille", async () => {
    auth.current = planner;
    service.getEventProgram.mockResolvedValue({ items: [], overlaps: [] });
    expect(await restoreProgramMomentAction({ eventId, itemId })).toEqual({ ok: false, error: "programItemNotFound" });
    expect(service.restoreProgramItem).toHaveBeenCalledOnce();
    expect(service.removeProgramItem).toHaveBeenCalledWith(planner.user.organizationId, itemId);
  });

  it("le moment de ce mariage se retire, puis revient", async () => {
    auth.current = planner;
    service.getEventProgram.mockResolvedValue({ items: [{ id: itemId }], overlaps: [] });
    expect(await removeProgramMomentAction({ eventId, itemId })).toEqual({ ok: true });
    expect(service.removeProgramItem).toHaveBeenCalledWith(planner.user.organizationId, itemId);
    expect(await restoreProgramMomentAction({ eventId, itemId })).toEqual({ ok: true });
  });

  it("une entrée mal formée est refusée avant tout appel", async () => {
    auth.current = planner;
    expect(await removeProgramMomentAction({ eventId: "pas-un-id", itemId })).toMatchObject({ ok: false });
    expect(await shiftProgramItemsAction({ eventId, itemIds: [itemId], minutes: 0 })).toMatchObject({ ok: false });
    expect(service.getEventProgram).not.toHaveBeenCalled();
    expect(service.shiftProgramItems).not.toHaveBeenCalled();
  });
});
