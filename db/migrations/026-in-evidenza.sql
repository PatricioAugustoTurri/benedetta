-- 026 · Una voce in evidenza nella pagina About
--
-- Eseguire una sola volta su un database che ha già la 025:
--   psql -d illustrando -f db/migrations/026-in-evidenza.sql
--
-- Un database nuovo non ne ha bisogno: db/schema.sql ha già tutto.
--
-- Come la 020–025, il sito la applica anche da solo quando parte
-- (src/lib/migrazioni.ts), ed è scritta per potersi ripetere.
--
-- In fondo ad About escono le parole di chi ha comprato o commissionato
-- —recensioni e testimonianze insieme— sotto «Dicono di me» (cliente,
-- 2026-12-17). Una sola sta in grande, e la sceglie lei dall'admin. Una in
-- tutto il sito, non una per tabella: chi la segna in una tabella la toglie
-- dall'altra, nella stessa transazione (src/lib/voci.ts). L'indice parziale
-- tiene almeno ogni tabella a una sola.

BEGIN;

ALTER TABLE recensioni ADD COLUMN IF NOT EXISTS in_evidenza boolean NOT NULL DEFAULT false;
ALTER TABLE testimonianze ADD COLUMN IF NOT EXISTS in_evidenza boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS recensioni_una_in_evidenza ON recensioni ((true)) WHERE in_evidenza;
CREATE UNIQUE INDEX IF NOT EXISTS testimonianze_una_in_evidenza ON testimonianze ((true)) WHERE in_evidenza;

COMMIT;
