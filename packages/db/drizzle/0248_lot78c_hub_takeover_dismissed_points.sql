-- Lot 78c (EVT-02, UX-01, UX-06 ; recette du 01/12/2026, R04 ; spécification validée par Julien le 01/12, schéma
-- hub) : « À compléter après la reprise » se pose en questions ; un « Non » (« pas besoin ») est gardé ici, par sa
-- clé de point, ou « contracts: » suivi du prestataire retenu pour un contrat. Des clés et des identifiants, aucune
-- donnée personnelle. Aucune étape de données (rien n'est en production) ; compatible avec l'image précédente
-- (ARC-14) : colonne ajoutée, vide par défaut.
ALTER TABLE "hub"."takeovers" ADD COLUMN "dismissed_points" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "hub"."takeovers" ADD CONSTRAINT "takeovers_dismissed_points_check" CHECK (cardinality("hub"."takeovers"."dismissed_points") <= 64 and array_to_string("hub"."takeovers"."dismissed_points", ' ') ~ '^((amounts|tasks|endTimes|clientLink|guests|contracts:[0-9a-f-]{36})( |$))*$');
