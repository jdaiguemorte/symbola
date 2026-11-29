// Lot 38a (MSG-01, MSG-02 ; D5, D6, D8) — règles pures des modèles d'e-mails : variables connues
// et indispensables, rendu sans variable vide, découpage en paragraphes et en bouton, empreinte des
// destinataires d'un envoi groupé.
import { describe, expect, it } from "vitest";
import { EMAIL_LOCALES, EMAIL_TEMPLATE_KINDS, VENDOR_REMINDER_STARTER_KEYS } from "@symbola/contracts";
import { starterEmailTemplate, starterMessageTemplates } from "@symbola/starter-templates";
import { EMAIL_TEMPLATE_RULES, emailTemplateVariables, messageTemplateVariables, recipientsDigest, renderEmailTemplate, renderMessageTemplate, validateEmailTemplate, validateMessageTemplate, variableToken } from "./email-template-rules";

describe("MSG-01 — E-mails de service depuis des modèles à variables, avec aperçu et envoi test", () => {
  it("chaque modèle de départ, en français et en anglais, n'emploie que ses variables et contient ses variables indispensables", () => {
    for (const kind of EMAIL_TEMPLATE_KINDS) {
      for (const required of EMAIL_TEMPLATE_RULES[kind].required) expect(EMAIL_TEMPLATE_RULES[kind].variables).toContain(required);
      for (const locale of EMAIL_LOCALES) {
        expect(validateEmailTemplate(kind, starterEmailTemplate(kind, locale)), `${kind} ${locale}`).toEqual({ unknown: [], missingRequired: [], tooLong: [] });
      }
    }
  });

  it("une variable inconnue, ou étrangère à ce modèle, est refusée ; le lien d'un e-mail de lien ne peut pas manquer", () => {
    expect(validateEmailTemplate("client_link", { subject: "Bonjour {{nom}}", body: "{{lien}} {{numéro_devis}}" })).toEqual({ unknown: ["nom", "numéro_devis"], missingRequired: [], tooLong: [] });
    expect(validateEmailTemplate("client_link", { subject: "Votre espace", body: "Bonjour {{prénom}}, à bientôt." })).toEqual({ unknown: [], missingRequired: ["link"], tooLong: [] });
    // Le lien dans l'objet seul ne suffit pas : il doit être dans le texte.
    expect(validateEmailTemplate("quote_signature", { subject: "{{lien}}", body: "Bonjour" }).missingRequired).toEqual(["link"]);
  });

  it("les variables s'écrivent en français ou en anglais, avec ou sans espaces dans les accolades", () => {
    expect(validateEmailTemplate("client_link", { subject: "Hello {{first_name}}", body: "{{ prénom }} : {{link}}" })).toEqual({ unknown: [], missingRequired: [], tooLong: [] });
    expect(emailTemplateVariables("client_link", "fr").map((variable) => variable.token)).toEqual(["{{prénom}}", "{{organisation}}", "{{évènement}}", "{{terme_clients}}", "{{lien}}", "{{valable_jusqu_au}}"]);
    expect(emailTemplateVariables("client_link", "en").find((variable) => variable.key === "link")).toEqual({ key: "link", token: "{{link}}", required: true });
  });

  it("le rendu remplace chaque variable ; un paragraphe fait du seul lien devient un bouton ; les sauts de ligne restent", () => {
    const rendered = renderEmailTemplate("task_reminder", { subject: "Vos tâches pour {{évènement}}", body: "Bonjour {{prénom}},\n\nVoici :\n{{tâches}}\n\n{{organisation}}" }, {
      first_name: "Léa",
      event: "votre mariage",
      tasks: "- Choisir les alliances\n- Valider le menu",
      organization: "Atelier Camille R.",
    });
    expect(rendered).toEqual({
      subject: "Vos tâches pour votre mariage",
      blocks: [
        { kind: "paragraph", text: "Bonjour Léa," },
        { kind: "paragraph", text: "Voici :\n- Choisir les alliances\n- Valider le menu" },
        { kind: "paragraph", text: "Atelier Camille R." },
      ],
      text: "Bonjour Léa,\n\nVoici :\n- Choisir les alliances\n- Valider le menu\n\nAtelier Camille R.",
      missing: [],
    });
    const link = renderEmailTemplate("client_link", { subject: "Votre espace", body: "Votre lien :\n\n{{ lien }}\n\nÀ bientôt" }, { link: "https://symbola.test/lien#abc" });
    expect(link.blocks).toEqual([
      { kind: "paragraph", text: "Votre lien :" },
      { kind: "button", url: "https://symbola.test/lien#abc", variable: "link" },
      { kind: "paragraph", text: "À bientôt" },
    ]);
    expect(link.text).toBe("Votre lien :\n\nhttps://symbola.test/lien#abc\n\nÀ bientôt");
  });

  it("aucun e-mail avec une variable vide : chaque variable employée sans valeur est nommée", () => {
    const rendered = renderEmailTemplate("program_published", { subject: "Programme : version {{version}}", body: "Bonjour {{prénom}}, le {{date_évènement}}." }, { first_name: "  ", version: "2" });
    expect(rendered.missing).toEqual(["first_name", "event_date"]);
    // Une variable non employée peut rester vide.
    expect(renderEmailTemplate("program_published", { subject: "v{{version}}", body: "Bonjour" }, { version: "2" }).missing).toEqual([]);
  });

  it("la variable sans valeur se nomme telle qu'elle s'écrit dans un modèle de cette langue", () => {
    expect(variableToken("event_date", "fr")).toBe("{{date_évènement}}");
    expect(variableToken("event_date", "en")).toBe("{{event_date}}");
    expect(variableToken("inconnue", "fr")).toBe("{{inconnue}}");
  });

  it("un texte trop long est refusé (objet 200, texte 5 000 caractères)", () => {
    expect(validateEmailTemplate("signed_copy", { subject: "x".repeat(201), body: "y".repeat(5001) }).tooLong).toEqual(["subject", "body"]);
  });
});

describe("MSG-02 — Garde-fou d'envoi groupé : nombre et liste des destinataires, confirmation explicite", () => {
  it("l'empreinte ne dépend ni de l'ordre ni de la casse des adresses, mais change dès qu'une personne change", () => {
    const lea = { name: "Léa Martin", email: "Lea.Martin@exemple.test" };
    const maxime = { name: "Maxime Dubois", email: "maxime@exemple.test" };
    expect(recipientsDigest([lea, maxime])).toBe(recipientsDigest([maxime, { ...lea, email: "lea.martin@exemple.test" }]));
    expect(recipientsDigest([lea, maxime])).not.toBe(recipientsDigest([lea]));
    expect(recipientsDigest([lea, maxime])).not.toBe(recipientsDigest([lea, { ...maxime, email: "max@exemple.test" }]));
    expect(recipientsDigest([lea])).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("HUB-21 — Modèles de messages de la planner (lot 38b, D10)", () => {
  it("les modèles de départ, en français et en anglais, n'emploient que les variables des messages", () => {
    for (const locale of EMAIL_LOCALES) {
      const starters = starterMessageTemplates(locale);
      // Lot 45 (CRM-05) : la brochure s'ajoute aux deux modèles de départ.
      // Lot 73f (P10) : les relances d'un contrat et d'un devis, avec leurs propres variables.
      expect(starters.map((starter) => starter.key)).toEqual(["first_request", "meeting", "brochure", "vendor_contract_reminder", "vendor_quote_reminder"]);
      for (const starter of starters) expect(validateMessageTemplate(starter, starter.key)).toEqual({ unknown: [], missingRequired: [], tooLong: [] });
    }
  });

  it("une variable inconnue, ou propre aux e-mails de service (le lien), est refusée ; le lieu s'écrit {{lieu}} ou {{place}}", () => {
    expect(validateMessageTemplate({ subject: "RDV", body: "Bonjour {{prénom}}, au {{lieu}} ou {{place}} : {{lien}} {{inconnue}}" }).unknown).toEqual(["lien", "inconnue"]);
    // Lot 45 (CRM-05) : la brochure et la page de réservation.
    expect(messageTemplateVariables("fr").map((variable) => variable.token)).toEqual(["{{prénom}}", "{{clients}}", "{{évènement}}", "{{date_évènement}}", "{{lieu}}", "{{organisation}}", "{{brochure}}", "{{lien_rendez_vous}}"]);
  });

  it("le rendu remplit chaque variable et garde les retours à la ligne ; aucune variable vide : chacune est nommée", () => {
    const rendered = renderMessageTemplate(
      { subject: "Rendez-vous pour {{évènement}}", body: "Bonjour {{prénom}},\r\n\nRendez-vous au {{lieu}} :\n- le … à …\n\n{{organisation}}" },
      { first_name: "Léa & Maxime", event: "votre mariage", place: "", organization: "Atelier Camille R." },
    );
    expect(rendered.subject).toBe("Rendez-vous pour votre mariage");
    expect(rendered.body).toBe("Bonjour Léa & Maxime,\n\nRendez-vous au {{lieu}} :\n- le … à …\n\nAtelier Camille R.");
    expect(rendered.missing).toEqual(["place"]);
  });
});

describe("PRE-02, HUB-21 — Modèles de relance d'un prestataire (lot 73f, P10)", () => {
  it("les deux relances de départ emploient le prestataire, son contact, le poste, les mariés, la date et l'agence, dans les deux langues", () => {
    for (const locale of EMAIL_LOCALES) {
      for (const key of VENDOR_REMINDER_STARTER_KEYS) {
        const starter = starterMessageTemplates(locale).find((template) => template.key === key)!;
        const rendered = renderMessageTemplate(starter, { first_name: "Sophie", vendor: "Fleurs de Lune", slot: "Fleuriste", clients: "Léa et Hugo", event_date: "12 juin 2027", organization: "Atelier Camille R." }, key);
        expect(rendered.missing).toEqual([]);
        for (const value of ["Sophie", "Fleurs de Lune", "Fleuriste", "Léa et Hugo", "12 juin 2027", "Atelier Camille R."]) expect(`${rendered.subject}\n${rendered.body}`).toContain(value);
      }
    }
  });

  it("{{prestataire}} n'est permis que dans les deux modèles de relance ; une variable inconnue y est refusée", () => {
    const text = { subject: "Relance", body: "Bonjour {{prénom}}, le contrat de {{prestataire}} pour {{poste}}." };
    expect(validateMessageTemplate(text).unknown).toEqual(["prestataire", "poste"]);
    expect(validateMessageTemplate(text, "vendor_contract_reminder").unknown).toEqual([]);
    expect(validateMessageTemplate({ ...text, body: "{{vendor}} {{lieu}} {{inconnue}}" }, "vendor_quote_reminder").unknown).toEqual(["lieu", "inconnue"]);
    expect(messageTemplateVariables("fr", "vendor_contract_reminder").map((variable) => variable.token)).toEqual(["{{prénom}}", "{{prestataire}}", "{{poste}}", "{{clients}}", "{{date_évènement}}", "{{organisation}}"]);
    expect(messageTemplateVariables("en", "vendor_quote_reminder").map((variable) => variable.token)).toEqual(["{{first_name}}", "{{vendor}}", "{{slot}}", "{{clients}}", "{{event_date}}", "{{organization}}"]);
  });

  it("une variable sans valeur (pas de contact) reste dans le texte et est nommée", () => {
    const rendered = renderMessageTemplate({ subject: "Contrat — {{clients}}", body: "Bonjour {{prénom}},\n\n{{prestataire}}" }, { clients: "Léa et Hugo", vendor: "Fleurs de Lune" }, "vendor_contract_reminder");
    expect(rendered).toEqual({ subject: "Contrat — Léa et Hugo", body: "Bonjour {{prénom}},\n\nFleurs de Lune", missing: ["first_name"] });
  });
});
