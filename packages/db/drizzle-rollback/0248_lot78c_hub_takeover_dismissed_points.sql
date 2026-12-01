-- Annulation de 0248 (lot 78c) : les « Non » de « À compléter après la reprise » sont oubliés ; les points
-- redeviennent ouverts tant que leur donnée manque. L'image précédente ne lit pas cette colonne.
ALTER TABLE "hub"."takeovers" DROP CONSTRAINT IF EXISTS "takeovers_dismissed_points_check";
--> statement-breakpoint
ALTER TABLE "hub"."takeovers" DROP COLUMN IF EXISTS "dismissed_points";
