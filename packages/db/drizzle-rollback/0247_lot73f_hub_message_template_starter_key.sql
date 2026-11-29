-- Annulation de 0247 (lot 73f) : les modèles de relance restent, comme des modèles ordinaires ; leur clé de
-- départ disparaît avec son index et son contrôle. L'image précédente ne lit pas cette colonne.
ALTER TABLE "hub"."message_templates" DROP CONSTRAINT IF EXISTS "message_templates_starter_key_check";
--> statement-breakpoint
DROP INDEX IF EXISTS "hub"."message_templates_starter_key_unique";
--> statement-breakpoint
ALTER TABLE "hub"."message_templates" DROP COLUMN IF EXISTS "starter_key";
