// Lot 74j (UX-09, HUB-28 ; D7, G8 ; spécification du lot 74, § 6.9 et § 7.1) — la table de la troisième
// vague : les groupes « Devis et factures », « Messages et automatismes » (hors automatismes et radar, faits
// au 74h) et « Rendez-vous », rubrique par rubrique et sous-écran par sous-écran. Pour chacun : l'en-tête
// commun (titre = libellé du menu, phrase, portée) ; la forme dite au § 7.1 (réglage isolé sans bouton,
// formulaire lié par sa barre, liste éditable avec « ✓ Enregistré » sur la ligne, modèles par leur
// fenêtre) ; l'adresse d'aujourd'hui toujours servie par la même page ; aucun libellé brut, en français et
// en anglais. Les parcours (lot-74j-parametres-vague-3.spec.ts) vérifient le reste à l'écran.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import fr from "@symbola/i18n/messages/fr.json";
import en from "@symbola/i18n/messages/en.json";
import { settingsMenu } from "@/app/settings-menu";

const APP = join(__dirname, "..");
const read = (path: string) => readFileSync(join(APP, path), "utf8");

type Shape = "R" | "L" | "E" | "M";
type Screen = {
  // La rubrique du menu (titre de l'en-tête), ou null pour un sous-écran (titre : le nom du modèle).
  rubric: string | null;
  header: string;
  page: string;
  shape: Shape;
  // Les fichiers qui portent les formulaires de cette forme.
  forms: string[];
};

const WAVE: Screen[] = [
  { rubric: "catalog", header: "catalog", page: "devis/catalogue/page.tsx", shape: "E", forms: ["devis/catalogue/catalog-list.tsx"] },
  { rubric: "quoteSettings", header: "quoteSettings", page: "devis/parametres/page.tsx", shape: "L", forms: ["devis/parametres/quote-settings-form.tsx"] },
  { rubric: "quoteDocuments", header: "quoteDocuments", page: "devis/parametres/documents/page.tsx", shape: "L", forms: ["devis/parametres/documents/document-settings-form.tsx"] },
  { rubric: "quoteTemplates", header: "quoteTemplates", page: "devis/modeles/page.tsx", shape: "M", forms: ["devis/modeles/page.tsx", "devis/modeles/template-forms.tsx"] },
  { rubric: "contractTemplates", header: "contractTemplates", page: "devis/modeles-contrat/page.tsx", shape: "M", forms: [] },
  { rubric: null, header: "contractTemplate", page: "devis/modeles-contrat/[templateId]/page.tsx", shape: "M", forms: ["devis/modeles-contrat/[templateId]/page.tsx"] },
  { rubric: "proposalTemplates", header: "proposalTemplates", page: "devis/modeles-proposition/page.tsx", shape: "M", forms: [] },
  { rubric: "messageTemplates", header: "messageTemplates", page: "parametres/messages/page.tsx", shape: "M", forms: [] },
  { rubric: null, header: "messageTemplate", page: "parametres/messages/[id]/page.tsx", shape: "M", forms: [] },
  { rubric: "emailTemplates", header: "emailTemplates", page: "parametres/emails/page.tsx", shape: "M", forms: [] },
  { rubric: null, header: "emailTemplate", page: "parametres/emails/[kind]/page.tsx", shape: "M", forms: [] },
  { rubric: null, header: "emailBranding", page: "parametres/emails/marque/page.tsx", shape: "L", forms: ["parametres/emails/marque/branding-form.tsx"] },
  { rubric: null, header: "emailTemplates", page: "parametres/emails/page.tsx", shape: "R", forms: ["parametres/emails/sender-form.tsx"] },
  { rubric: "senderAddress", header: "senderAddress", page: "parametres/adresse-envoi/page.tsx", shape: "L", forms: ["parametres/adresse-envoi/sender-address-form.tsx"] },
  { rubric: "followUp", header: "followUp", page: "parametres/relances/page.tsx", shape: "R", forms: ["parametres/relances/follow-up-form.tsx", "parametres/relances/prospect-follow-up-form.tsx"] },
  { rubric: "paymentReminders", header: "paymentReminders", page: "devis/relances/page.tsx", shape: "R", forms: ["devis/relances/reminder-settings-form.tsx"] },
  { rubric: "appointmentTypes", header: "appointmentTypes", page: "rendez-vous/reglages/page.tsx", shape: "R", forms: ["rendez-vous/reglages/booking-page-form.tsx"] },
  { rubric: null, header: "appointmentType", page: "rendez-vous/reglages/types/[id]/page.tsx", shape: "M", forms: [] },
  { rubric: "appointmentAvailability", header: "appointmentAvailability", page: "rendez-vous/disponibilites/page.tsx", shape: "M", forms: [] },
];

const RAW = [/\{\{/, /\bPUSH\b/, /\bJSON\b/, /\bZIP\b/];
const wave3 = (messages: typeof fr) => (messages.SettingsPattern as unknown as { wave3: { headers: Record<string, string> } }).wave3;
const menuText = (messages: typeof fr, key: string) => (messages.SettingsMenu.rubrics as Record<string, { label: string; hint: string }>)[key];

describe("UX-09 — Troisième vague : l'en-tête commun et sa portée (lot 74j, critère 1, G8)", () => {
  for (const screen of WAVE) {
    it(`${screen.page} : l'en-tête commun, titré du libellé du menu, avec sa phrase et sa portée`, () => {
      const source = read(screen.page);
      expect(source).toContain("<SettingsHeader");
      expect(source).toContain("settingsScopeLine(");
      expect(source).toContain(`wave3.headers.${screen.header}`);
      if (screen.rubric) expect(source).toContain(`rubrics.${screen.rubric}.label`);
      // L'ancien titre nu disparaît : un seul titre, celui de l'en-tête.
      expect(source).not.toMatch(/<PageHeader\b/);
    });
  }
});

describe("UX-09 — Troisième vague : la forme dite au § 7.1 (lot 74j, critère 2, D7)", () => {
  for (const screen of WAVE.filter((entry) => entry.forms.length > 0)) {
    it(`${screen.page} : forme ${screen.shape}`, () => {
      for (const file of screen.forms) {
        const source = read(file);
        if (screen.shape === "R") {
          // Un réglage isolé s'enregistre seul : aucun bouton « Enregistrer » dans la liste de réglages.
          expect(source, file).toContain("<AutoSettingForm");
          expect(source, file).toContain("<SettingStatus");
          expect(source.match(/<AutoSettingForm[\s\S]*?<\/AutoSettingForm>/g)?.join("") ?? "", file).not.toContain('type="submit"');
        }
        if (screen.shape === "L") {
          expect(source, file).toContain("<SettingsSaveBar");
          // La barre porte le seul bouton d'envoi du formulaire.
          expect(source, file).not.toMatch(/<button\s+type="submit"/);
        }
        if (screen.shape === "E") {
          expect(source, file).toContain("<AutosaveList");
          expect(source, file).toContain("rowStatus=");
        }
        if (screen.shape === "M") {
          // Un modèle s'ouvre dans sa fenêtre : renommer ne se déplie plus sous la ligne.
          expect(source, file).not.toContain("<details");
        }
      }
    });
  }
});

describe("UX-09 — Troisième vague : les adresses d'aujourd'hui servent toujours (lot 74j, critère 3)", () => {
  const all = { events: true, budget: true, quotes: true, vendors: true, guests: true, appointments: true, isOwner: true, selfService: true };
  const rubrics = settingsMenu(all).flatMap((group) => group.items);
  for (const screen of WAVE.filter((entry) => entry.rubric)) {
    it(`« ${screen.rubric} » mène à ${screen.page}, à la même adresse qu'avant`, () => {
      const item = rubrics.find((entry) => entry.key === screen.rubric);
      expect(item, screen.rubric ?? "").toBeDefined();
      const path = item!.href.split("#")[0]!.replace(/^\//, "");
      expect(existsSync(join(APP, path, "page.tsx")), path).toBe(true);
      expect(`${path}/page.tsx`).toBe(screen.page);
    });
  }
});

describe("UX-09 — Troisième vague : aucun libellé brut (lot 74j, critère 4, C-76)", () => {
  for (const [language, messages] of [["fr", fr], ["en", en]] as const) {
    for (const screen of WAVE) {
      it(`${language} — ${screen.header} : la phrase et le titre existent, sans libellé brut`, () => {
        const hint = wave3(messages).headers[screen.header];
        expect(hint, screen.header).toBeTruthy();
        const texts = [hint!];
        if (screen.rubric) {
          const rubric = menuText(messages, screen.rubric);
          expect(rubric?.label).toBeTruthy();
          texts.push(rubric!.label, rubric!.hint);
        }
        for (const text of texts) for (const pattern of RAW) expect(text, `${screen.header} : ${text}`).not.toMatch(pattern);
      });
    }
  }
});
