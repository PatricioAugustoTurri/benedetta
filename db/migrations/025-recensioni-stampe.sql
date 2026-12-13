-- 025 · Una recensione sola per tutte le stampe, con una foto se si vuole
--
-- Eseguire una sola volta su un database che ha già la 024:
--   psql -d illustrando -f db/migrations/025-recensioni-stampe.sql
--
-- Un database nuovo non ne ha bisogno: db/schema.sql ha già tutto.
--
-- Come la 020–024, il sito la applica anche da solo quando parte
-- (src/lib/migrazioni.ts), ed è scritta per potersi ripetere.
--
-- Quasi sempre chi compra stampe ne prende più d'una, e dargli un QR per
-- ognuna è troppo (cliente, 2026-12-13). Le stampe si recensiscono come
-- categoria: un ordine —o un QR dato al mercato— lascia una recensione sola
-- per tutte, e la pagina di ogni stampa le mostra tutte. Le recensioni già
-- scritte su una stampa sola restano com'erano, e si vedono insieme alle
-- nuove.
--
-- E chi recensisce può aggiungere una foto: dove l'ha appesa, in che
-- cornice. Facoltativa. Anche chi lascia una testimonianza per un ritratto
-- o un'illustrazione, dal QR del servizio.

BEGIN;

-- --------------------------------------------------------------------------
-- recensioni — di un prodotto o di una categoria, mai di tutti e due.
-- --------------------------------------------------------------------------
ALTER TABLE recensioni ALTER COLUMN prodotto DROP NOT NULL;
ALTER TABLE recensioni
  ADD COLUMN IF NOT EXISTS categoria text REFERENCES categorie (slug) ON DELETE CASCADE,
  -- { url, width, height, publicId } su Cloudinary. Vuota: niente foto.
  ADD COLUMN IF NOT EXISTS foto jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recensioni_un_soggetto') THEN
    ALTER TABLE recensioni
      ADD CONSTRAINT recensioni_un_soggetto CHECK (num_nonnulls(prodotto, categoria) = 1);
  END IF;
END $$;

-- Un ordine recensisce una categoria una volta sola, come un prodotto.
CREATE UNIQUE INDEX IF NOT EXISTS recensioni_una_per_categoria
  ON recensioni (ordine, categoria) WHERE categoria IS NOT NULL;
CREATE INDEX IF NOT EXISTS recensioni_categoria
  ON recensioni (categoria, created_at DESC) WHERE categoria IS NOT NULL;

-- --------------------------------------------------------------------------
-- inviti_recensione — anche il QR può essere di una categoria.
-- --------------------------------------------------------------------------
ALTER TABLE inviti_recensione ALTER COLUMN prodotto DROP NOT NULL;
ALTER TABLE inviti_recensione
  ADD COLUMN IF NOT EXISTS categoria text REFERENCES categorie (slug) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'inviti_recensione_un_soggetto') THEN
    ALTER TABLE inviti_recensione
      ADD CONSTRAINT inviti_recensione_un_soggetto CHECK (num_nonnulls(prodotto, categoria) = 1);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS inviti_recensione_categoria ON inviti_recensione (categoria);

-- --------------------------------------------------------------------------
-- testimonianze — la foto anche qui: il ritratto appeso, incorniciato.
-- --------------------------------------------------------------------------
ALTER TABLE testimonianze ADD COLUMN IF NOT EXISTS foto jsonb;

COMMIT;
