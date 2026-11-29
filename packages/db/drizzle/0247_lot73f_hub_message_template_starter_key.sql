-- Lot 73f (PRE-02, HUB-21 ; spécification du lot 73, § 5.6 ; P10, accord de Julien du 27/11/2026 pour le schéma
-- hub) : un modèle de message peut venir d'un modèle de départ, nommé par sa clé (« vendor_contract_reminder »,
-- « vendor_quote_reminder »). La fenêtre « Relancer… » retrouve ainsi le modèle de relance de l'agence même
-- renommé ; un seul modèle vivant par clé, par organisation et par langue (index partiel : la corbeille n'y compte
-- pas). La clé n'est pas une donnée personnelle. Aucune étape de données (rien n'est en production) ; compatible
-- avec l'image précédente (ARC-14) : colonne ajoutée, nulle.
ALTER TABLE "hub"."message_templates" ADD COLUMN "starter_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "message_templates_starter_key_unique" ON "hub"."message_templates" USING btree ("organization_id","starter_key","locale") WHERE "hub"."message_templates"."starter_key" is not null and "hub"."message_templates"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "hub"."message_templates" ADD CONSTRAINT "message_templates_starter_key_check" CHECK ("hub"."message_templates"."starter_key" is null or char_length("hub"."message_templates"."starter_key") between 1 and 64);