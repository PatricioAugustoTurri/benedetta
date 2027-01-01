-- 027 · Il Calendario 2027 è esaurito
--
-- Eseguire una sola volta su un database che ha già la 026:
--   psql -d illustrando -f db/migrations/027-calendario-esaurito.sql
--
-- Come la 020–026, il sito la applica anche da solo quando parte
-- (src/lib/migrazioni.ts), ed è scritta per potersi ripetere.
--
-- L'ordine del 2026-12-31 si è portato via l'ultima copia (cliente,
-- 2027-01-01). Il calendario era nato senza copie contate (scorte NULL), e
-- quindi si poteva comprare all'infinito. Con scorte a 0 resta nello Shop
-- come «Esaurito», senza carrello, con «Chiedi quando torna».
--
-- Tocca solo i calendari che non si contano: se lei scrive un numero dal
-- magazzino —una ristampa—, al prossimo avvio non torna a zero.

BEGIN;

UPDATE prodotti SET scorte = 0
 WHERE categoria = 'calendario-2027' AND scorte IS NULL;

COMMIT;
