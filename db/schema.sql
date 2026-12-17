-- illustrando · schema
--
-- Database: illustrando (PostgreSQL 17)
-- Eseguire con:  psql -d illustrando -f db/schema.sql
--
-- Questo file è la fonte di verità della struttura. Se cambia una colonna,
-- cambia prima qui e poi nel database: al contrario, la prossima macchina che
-- avvia il progetto parte con uno schema che non è quello in uso.

BEGIN;

-- --------------------------------------------------------------------------
-- works — l'archivio d'opera
--
-- Una riga per pezzo, e l'unica fonte: il sito legge da qui. Ha sostituito
-- src/data/illustrations.ts, che è stato eliminato. Chi scrive è /admin.
-- --------------------------------------------------------------------------
CREATE TABLE works (
  id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- L'identificatore del link permanente: /opera/<slug>. Va UNIQUE perché un
  -- URL già condiviso non può cominciare a puntare a un'altra opera. Il CHECK
  -- lo mantiene adatto a un URL: minuscole, numeri e trattini, nient'altro.
  slug        text        NOT NULL UNIQUE
              CONSTRAINT works_slug_formato CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),

  title       text        NOT NULL
              CONSTRAINT works_title_no_vacio CHECK (length(trim(title)) > 0),

  -- Il contesto della commissione, per la pagina dell'opera. Può mancare: un
  -- pezzo può entrare nell'archivio prima che il suo testo sia scritto.
  description text,

  -- Le immagini dell'opera, in ordine: la prima è la copertina, quella che
  -- esce nella griglia dell'archivio. È un array e non una colonna singola
  -- perché ogni pezzo ha più di uno scatto —il fronte, un dettaglio, il foglio
  -- sul tavolo— e quel numero cambia da opera a opera.
  --
  -- jsonb e non text[] perché ogni immagine non è solo un indirizzo: Next.js
  -- ha bisogno delle misure reali del file per riservare lo spazio prima del
  -- caricamento, e l'alt è un obbligo di accessibilità, non un extra. Un
  -- array di URL sciolti obbligherebbe a conservare tutto questo altrove.
  --
  -- Segue la convenzione che già usavano products.image e categories.portada
  -- in questo stesso database.
  --
  -- Forma di ogni elemento:
  --   { "url": "/ilustraciones/01-a.jpg",   -- obbligatoria
  --     "alt": "Ramo con foglie sotto un cerchio",
  --     "width": 900,
  --     "height": 1200 }
  --
  -- Un elemento può essere un video MP4 invece di un'immagine: porta in più
  -- "tipo": "video", e l'URL è quello di Cloudinary sotto /video/upload/.
  -- Senza "tipo" è un'immagine, quindi le righe salvate prima dei video
  -- restano valide così come sono e non serve nessuna migrazione.
  image       jsonb       NOT NULL DEFAULT '[]'::jsonb
              -- Due regole, ed entrambe riguardano la forma e non il
              -- contenuto: che sia un array, e che nessun elemento arrivi
              -- senza url. Va con jsonpath perché un CHECK non ammette
              -- sottoquery, quindi non si può percorrere l'array con un
              -- SELECT.
              --
              -- La seconda conta invece di cercare quello sbagliato: un filtro
              -- `? (@.url.type() != "string")` non prende l'elemento che non
              -- ha `url` —se la chiave non c'è, non c'è niente da confrontare e
              -- il filtro non lo vede passare—. Contando quelli che ce l'hanno
              -- ed esigendo che siano tutti, anche quello mancante cade lo
              -- stesso.
              --
              -- Il CASE non è un ornamento: Postgres non garantisce l'ordine
              -- in cui valuta un AND, e jsonb_array_length su qualcosa che non
              -- è un array non restituisce falso, esplode. Il CASE garantisce
              -- invece che si guardi prima il tipo.
              CONSTRAINT works_image_es_arreglo CHECK (jsonb_typeof(image) = 'array')
              CONSTRAINT works_image_con_url CHECK (
                CASE WHEN jsonb_typeof(image) = 'array' THEN
                  jsonb_array_length(
                    jsonb_path_query_array(image, '$[*] ? (@.url.type() == "string")')
                  ) = jsonb_array_length(image)
                ELSE true END
              ),

  -- L'anno dell'opera. È un dato della scheda, non l'ordine dell'archivio: si
  -- mostra accanto al titolo e non decide niente. smallint basta e avanza.
  -- Il limite inferiore è arbitrario ma intercetta l'errore reale: un anno di
  -- due cifre o un refuso di quattro cifre che comincia con 1.
  year        smallint    NOT NULL
              CONSTRAINT works_year_plausible CHECK (year BETWEEN 1900 AND 2200),

  -- Il posto del pezzo nella griglia, che lo decide lei trascinando in /admin.
  -- È l'unica colonna che esiste per una decisione di curatela e non per un
  -- dato dell'opera.
  --
  -- Esiste perché l'ordine precedente —anno decrescente, e a parità di anno
  -- l'id più alto per primo— non l'aveva scelto nessuno: quale pezzo aprisse
  -- il sito era lasciato alla data dell'opera e al numero che le era toccato
  -- in tabella.
  --
  -- È un ordinale, non un indice: si legge solo in confronto agli altri, e non
  -- deve per forza essere contiguo né cominciare da 1. Un'opera nuova entra
  -- con il minimo meno uno, così l'ultima caricata apre la griglia;
  -- riordinare rinumera tutto da 1 a n.
  position    integer     NOT NULL,

  -- Acquerello, gouache, matita, serigrafia, inchiostro e digitale… Testo
  -- libero di proposito: è la scheda di un pezzo fatto a mano, e rinchiuderlo
  -- in una lista fissa obbligherebbe a migrare la tabella ogni volta che lei
  -- prova qualcosa di nuovo.
  tecnica     text        NOT NULL
              CONSTRAINT works_tecnica_no_vacia CHECK (length(trim(tecnica)) > 0),

  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Due opere non possono reclamare lo stesso posto: se succede, la griglia si
-- riordina da sola fra due caricamenti e non c'è modo di accorgersene
-- guardando.
--
-- DEFERRABLE INITIALLY DEFERRED perché riordinare è, per definizione, passare
-- per stati in cui due righe si calpestano: spostare la quinta al primo posto
-- fa scorrere quattro opere di una casella, e in mezzo a quell'UPDATE ci sono
-- duplicati. Si verifica alla chiusura della transazione, quando l'ordine è
-- ormai un ordine.
--
-- Il vincolo lascia il proprio indice su `position`, che è l'unico ordine in
-- cui si percorre l'archivio, quindi non serve crearne nessun altro. Non c'è
-- un indice su `year`: nessuna query ordina né filtra per quello.
ALTER TABLE works
  ADD CONSTRAINT works_position_unica UNIQUE (position) DEFERRABLE INITIALLY DEFERRED;

-- --------------------------------------------------------------------------
-- updated_at si mantiene da solo.
--
-- Nel trigger e non nell'applicazione: se la data dipendesse dal fatto che chi
-- scrive si ricordi di metterla, il giorno in cui qualcuno corregge un titolo
-- con un UPDATE a mano da psql la colonna mentirebbe, che è peggio che non
-- averla.
-- --------------------------------------------------------------------------
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER works_set_updated_at
  BEFORE UPDATE ON works
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------------------------
-- categorie — le parti dello Shop
--
-- Le crea lei da /admin/shop. Le due di servizio sono fisse e hanno la loro
-- riga in `servizi`; tutte le altre sono come Stampe: prodotti con formati,
-- prezzo e carrello. Vedi la migrazione 013.
-- --------------------------------------------------------------------------
CREATE TABLE categorie (
  -- /shop/<slug>. Non si cambia dopo: un link condiviso resta quello.
  slug        text        PRIMARY KEY
              CONSTRAINT categorie_slug_formato CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),

  -- Il nome nel menu, nel footer e sulla porta di /shop.
  label       text        NOT NULL
              CONSTRAINT categorie_label_misura CHECK (length(trim(label)) BETWEEN 1 AND 60),

  -- 'servizio': una pagina sola che porta al modulo. 'prodotti': una lista che si compra.
  tipo        text        NOT NULL DEFAULT 'prodotti'
              CONSTRAINT categorie_tipo_valido CHECK (tipo IN ('servizio', 'prodotti')),

  -- Nasce nascosta, come una stampa nasce bozza.
  visibile    boolean     NOT NULL DEFAULT false,

  -- L'ordine del menu, del footer e delle porte.
  position    integer     NOT NULL,

  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE categorie
  ADD CONSTRAINT categorie_position_unica UNIQUE (position) DEFERRABLE INITIALLY DEFERRED;

CREATE TRIGGER categorie_set_updated_at
  BEFORE UPDATE ON categorie
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO categorie (slug, label, tipo, visibile, position) VALUES
  ('illustrazioni-personalizzate', 'Illustrazioni Personalizzate', 'servizio', true, 1),
  ('ritratti-illustrati', 'Ritratti Illustrati', 'servizio', true, 2),
  ('stampe', 'Stampe', 'prodotti', true, 3),
  ('calendario-2027', 'Calendario 2027', 'prodotti', false, 4);

-- --------------------------------------------------------------------------
-- prodotti — quello che si compra nello Shop
--
-- Una riga per stampa, e si aggiungono di continuo. Ritratti e illustrazioni
-- su commissione non stanno qui: sono due servizi fissi, in `servizi`.
-- --------------------------------------------------------------------------
CREATE TABLE prodotti (
  id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- Una categoria di tipo 'prodotti': Stampe, o una di quelle che lei crea.
  -- È nell'indirizzo (/shop/<categoria>/<slug>) e nell'ordine; ritratti e
  -- illustrazioni non sono prodotti ma servizi, e vivono in `servizi`.
  categoria   text        NOT NULL DEFAULT 'stampe'
              CONSTRAINT prodotti_categoria_fkey REFERENCES categorie (slug) ON UPDATE CASCADE,

  -- /shop/<categoria>/<slug>. Unico in tutto il negozio e non per categoria:
  -- è anche quello che viaggia in /contatti?prodotto=<slug>, e lì la
  -- categoria non c'è.
  slug        text        NOT NULL UNIQUE
              CONSTRAINT prodotti_slug_formato CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),

  title       text        NOT NULL
              CONSTRAINT prodotti_title_no_vacio CHECK (length(trim(title)) > 0),

  description text,

  -- La stessa forma di works.image, con le stesse due regole: è un array, e
  -- nessun elemento senza url. Così l'admin carica le immagini con lo stesso
  -- codice delle opere.
  image       jsonb       NOT NULL DEFAULT '[]'::jsonb
              CONSTRAINT prodotti_image_es_arreglo CHECK (jsonb_typeof(image) = 'array')
              CONSTRAINT prodotti_image_con_url CHECK (
                CASE WHEN jsonb_typeof(image) = 'array' THEN
                  jsonb_array_length(
                    jsonb_path_query_array(image, '$[*] ? (@.url.type() == "string")')
                  ) = jsonb_array_length(image)
                ELSE true END
              ),

  -- I formati in vendita, in ordine: [{ "formato": "A4", "prezzo": 1500 }].
  --
  -- Il prezzo è in centesimi e intero. Mai decimale: 0,1 + 0,2 non fa 0,3 in
  -- virgola mobile, e un totale di carrello sbagliato di un centesimo è un
  -- totale sbagliato.
  --
  -- jsonb dentro la riga e non una tabella a parte perché un formato non
  -- esiste da solo: non si cerca, non si ordina, non si collega a niente.
  -- Viaggia sempre con la sua stampa.
  formati     jsonb       NOT NULL DEFAULT '[]'::jsonb
              CONSTRAINT prodotti_formati_es_arreglo CHECK (jsonb_typeof(formati) = 'array')
              -- Ogni formato ha un nome e un prezzo intero positivo. Si contano
              -- quelli buoni e si esige che siano tutti, per la stessa ragione
              -- di works.image: un filtro sui cattivi non vede la chiave che
              -- manca.
              CONSTRAINT prodotti_formati_validi CHECK (
                CASE WHEN jsonb_typeof(formati) = 'array' THEN
                  jsonb_array_length(
                    jsonb_path_query_array(
                      formati,
                      '$[*] ? (@.formato.type() == "string" && @.prezzo.type() == "number" && @.prezzo > 0 && @.prezzo == @.prezzo.floor())'
                    )
                  ) = jsonb_array_length(formati)
                ELSE true END
              ),

  -- I colori in cui si sceglie, in ordine: [{ "nome": "Verde", "tinta": "#5e7d4f" }].
  -- La copertina del calendario. Non cambiano il prezzo, quindi non sono
  -- formati; vuoto, chi compra non sceglie niente. Vedi la migrazione 014.
  colori      jsonb       NOT NULL DEFAULT '[]'::jsonb
              CONSTRAINT prodotti_colori_es_arreglo CHECK (jsonb_typeof(colori) = 'array')
              CONSTRAINT prodotti_colori_validi CHECK (
                CASE WHEN jsonb_typeof(colori) = 'array' THEN
                  jsonb_array_length(
                    jsonb_path_query_array(
                      colori,
                      '$[*] ? (@.nome.type() == "string" && @.tinta.type() == "string" && @.tinta like_regex "^#[0-9a-f]{6}$")'
                    )
                  ) = jsonb_array_length(colori)
                ELSE true END
              ),

  -- Da quale opera dell'archivio esce la stampa, se esce da una. La pagina
  -- dell'opera allora dice «Disponibile come stampa», e la stampa rimanda
  -- all'originale. ON UPDATE CASCADE perché lei può rinominare l'opera; ON
  -- DELETE SET NULL perché cancellare un'opera non deve cancellare la stampa.
  opera_slug  text        REFERENCES works (slug) ON UPDATE CASCADE ON DELETE SET NULL,

  -- La stampa appesa in una stanza: nella griglia dello Shop prende il posto
  -- della copertina quando il mouse si ferma sopra per un secondo. Uno solo,
  -- con la forma di un elemento di `image`, o niente. Vedi la migrazione 004.
  mockup      jsonb
              CONSTRAINT prodotti_mockup_con_url CHECK (
                mockup IS NULL
                OR (jsonb_typeof(mockup) = 'object' AND jsonb_typeof(mockup -> 'url') = 'string')
              ),

  -- Bozza o pubblicato. Parte da bozza: si carica con calma e si mostra
  -- quando è pronto, invece di caricare di notte per non farsi vedere a metà.
  pubblicato  boolean     NOT NULL DEFAULT false,

  -- Le copie che ha, per i prodotti che finiscono —i quaderni—. NULL: non si
  -- contano, come le stampe, che si stampano su ordinazione. Ogni ordine
  -- pagato le scala; a zero il prodotto resta nello Shop come esaurito.
  -- Vedi la migrazione 016.
  scorte      integer
              CONSTRAINT prodotti_scorte_positive CHECK (scorte IS NULL OR scorte >= 0),

  -- Il posto dentro la sua categoria. Stesso ragionamento di works.position.
  position    integer     NOT NULL,

  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),

  -- Una stampa senza formati non si può comprare.
  CONSTRAINT prodotti_formati_presenti CHECK (
    CASE WHEN jsonb_typeof(formati) = 'array' THEN jsonb_array_length(formati) > 0 ELSE true END
  )
);

-- Due prodotti della stessa categoria non si contendono lo stesso posto.
-- Differito, come in works, perché riordinare passa per stati in cui due righe
-- si calpestano.
ALTER TABLE prodotti
  ADD CONSTRAINT prodotti_position_unica UNIQUE (categoria, position) DEFERRABLE INITIALLY DEFERRED;

CREATE TRIGGER prodotti_set_updated_at
  BEFORE UPDATE ON prodotti
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------------------------
-- servizi — i due lavori su commissione
--
-- Due righe e mai di più né di meno. La chiave è lo slug, e il CHECK ammette
-- solo i due: non c'è un INSERT da fare dall'admin, né un DELETE. L'admin le
-- modifica e basta.
-- --------------------------------------------------------------------------
CREATE TABLE servizi (
  slug        text        PRIMARY KEY
              CONSTRAINT servizi_slug_valido CHECK (
                slug IN ('illustrazioni-personalizzate', 'ritratti-illustrati')
              ),

  title       text        NOT NULL
              CONSTRAINT servizi_title_no_vacio CHECK (length(trim(title)) > 0),

  -- Di cosa si tratta e come funziona: quello che si legge prima di scriverle.
  description text,

  -- La stessa forma di works.image e prodotti.image, con le stesse regole.
  image       jsonb       NOT NULL DEFAULT '[]'::jsonb
              CONSTRAINT servizi_image_es_arreglo CHECK (jsonb_typeof(image) = 'array')
              CONSTRAINT servizi_image_con_url CHECK (
                CASE WHEN jsonb_typeof(image) = 'array' THEN
                  jsonb_array_length(
                    jsonb_path_query_array(image, '$[*] ? (@.url.type() == "string")')
                  ) = jsonb_array_length(image)
                ELSE true END
              ),

  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER servizi_set_updated_at
  BEFORE UPDATE ON servizi
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Le due righe esistono da subito, col solo nome: il testo e le immagini li
-- mette lei da /admin/shop.
INSERT INTO servizi (slug, title) VALUES
  ('illustrazioni-personalizzate', 'Illustrazioni Personalizzate'),
  ('ritratti-illustrati', 'Ritratti Illustrati');

-- --------------------------------------------------------------------------
-- copertine — l'immagine di ogni categoria nella pagina /shop
--
-- Una riga per categoria che ne ha una; senza copertina la riga non c'è e la
-- pagina usa la prima immagine del servizio o della prima stampa. Vedi la
-- migrazione 005.
-- --------------------------------------------------------------------------
CREATE TABLE copertine (
  categoria   text        PRIMARY KEY
              CONSTRAINT copertine_categoria_fkey REFERENCES categorie (slug) ON UPDATE CASCADE ON DELETE CASCADE,

  -- Un elemento come quelli di works.image.
  immagine    jsonb       NOT NULL
              CONSTRAINT copertine_immagine_con_url CHECK (
                jsonb_typeof(immagine) = 'object' AND jsonb_typeof(immagine -> 'url') = 'string'
              ),

  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER copertine_set_updated_at
  BEFORE UPDATE ON copertine
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------------------------
-- ordini — quello che è stato pagato
--
-- Una riga per pagamento riuscito, e la scrive solo la conferma di SumUp:
-- nessuno la crea dal sito. Il carrello non c'è qui: vive nel browser di chi
-- compra finché non paga.
-- --------------------------------------------------------------------------
CREATE TABLE ordini (
  id                integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- Il pagamento SumUp da cui viene. UNIQUE perché lo confermano due
  -- ingressi —l'avviso di SumUp e la pagina di ringraziamento— e un ordine
  -- ripetuto si spedirebbe due volte. Vedi la 011.
  pagamento         text        NOT NULL CONSTRAINT ordini_pagamento_key UNIQUE,
  -- Il codice della transazione che lei ritrova nell'app di SumUp.
  transazione       text,

  nome              text,
  email             text        NOT NULL,
  -- Per il corriere.
  telefono          text CONSTRAINT ordini_telefono_misura CHECK (telefono IS NULL OR length(telefono) <= 24),
  -- Obbligatorio per chi spedisce in Italia; vuoto altrove. Vedi la 011.
  codice_fiscale    text CONSTRAINT ordini_codice_fiscale_forma CHECK (codice_fiscale IS NULL OR codice_fiscale ~ '^([A-Z0-9]{16}|[0-9]{11})$'),

  -- Spedito, o ritirato da chi compra nel negozio di Foligno. Vedi la 015.
  consegna          text        NOT NULL DEFAULT 'spedizione'
                    CONSTRAINT ordini_consegna_valida CHECK (consegna IN ('spedizione', 'ritiro')),

  -- L'indirizzo di spedizione così come l'ha scritto chi compra:
  -- { "line1", "line2", "city", "postal_code", "state", "country" }.
  -- Per un ritiro, tutte le chiavi vuote.
  indirizzo         jsonb       NOT NULL,

  -- Una fotografia di quello che si è comprato, non un riferimento:
  -- [{ "slug", "title", "formato", "prezzo", "quantita" }]. Se domani lei
  -- cambia il prezzo o il titolo di una stampa, l'ordine di ieri deve dire
  -- ancora quello che è stato pagato.
  righe             jsonb       NOT NULL
                    CONSTRAINT ordini_righe_es_arreglo CHECK (jsonb_typeof(righe) = 'array'),

  -- In centesimi, come i prezzi.
  subtotale         integer     NOT NULL CHECK (subtotale >= 0),
  spedizione        integer     NOT NULL CHECK (spedizione >= 0),
  totale            integer     NOT NULL CHECK (totale >= 0),

  -- Quanto ha tolto un codice sconto, e quale. Vedi la 010.
  sconto            integer     NOT NULL DEFAULT 0 CONSTRAINT ordini_sconto_positivo CHECK (sconto >= 0),
  codice            text,

  -- Pagato quando arriva, spedito quando lei lo segna, rimborsato quando
  -- restituisce i soldi. Vedi la 012.
  stato             text        NOT NULL DEFAULT 'pagato'
                    CONSTRAINT ordini_stato_valido CHECK (stato IN ('pagato', 'spedito', 'rimborsato')),

  -- La spedizione, che chi ha comprato riceve per mail. Vedi la 008.
  spedito_at        timestamptz,
  corriere          text CONSTRAINT ordini_corriere_misura CHECK (corriere IS NULL OR length(corriere) <= 80),
  tracking          text CONSTRAINT ordini_tracking_misura CHECK (tracking IS NULL OR length(tracking) <= 300),
  cliente_avvisato_at timestamptz,
  -- Solo per il ritiro: quando lei l'ha segnato pronto. Vedi la 015.
  pronto_at         timestamptz,
  rimborsato_at     timestamptz,

  -- La chiave del link /recensione/<chiave>, quando lei ha chiesto la
  -- recensione per mail e quando il link è stato usato: vale una volta
  -- sola. Vedi la 020 e la 021.
  recensione_chiave text        NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '')
                    CONSTRAINT ordini_recensione_chiave_key UNIQUE,
  recensione_chiesta_at timestamptz,
  recensione_usata_at   timestamptz,

  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- L'elenco dell'admin va dal più recente.
CREATE INDEX ordini_created_at ON ordini (created_at DESC);
CREATE INDEX ordini_codice ON ordini (codice) WHERE codice IS NOT NULL;

CREATE TRIGGER ordini_set_updated_at
  BEFORE UPDATE ON ordini
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------------------------
-- pagamenti — l'ordine prima di essere pagato
--
-- Una riga ogni volta che qualcuno parte per SumUp: tutto quello che serve
-- per scrivere l'ordine quando SumUp dice che è pagato. Il sito butta quelle
-- di più di sette giorni. Vedi la 011.
-- --------------------------------------------------------------------------
CREATE TABLE pagamenti (
  riferimento uuid        PRIMARY KEY,
  checkout    text        UNIQUE,
  bozza       jsonb       NOT NULL,
  totale      integer     NOT NULL CHECK (totale > 0),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pagamenti_created_at ON pagamenti (created_at);

-- --------------------------------------------------------------------------
-- iscritti — chi riceve la newsletter
--
-- Tre stati, letti dalle date: in attesa (confermato_at nullo), iscritto
-- (confermato e non disiscritto), disiscritto. Chi si disiscrive resta nella
-- tabella con la data: è la prova che non gli si deve più scrivere.
-- --------------------------------------------------------------------------
CREATE TABLE iscritti (
  id                  integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- Sempre in minuscolo, così «Ana@x.it» e «ana@x.it» sono la stessa persona.
  email               text        NOT NULL UNIQUE
                      CONSTRAINT iscritti_email_formato CHECK (
                        email = lower(email) AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
                      ),

  -- Il segreto dei link di conferma e di disiscrizione. Non si indovina e
  -- non dice niente di chi è.
  token               text        NOT NULL UNIQUE,

  -- Facoltativo: la newsletter comincia con «Ciao <nome>,». Vedi la 007.
  nome                text
                      CONSTRAINT iscritti_nome_misura CHECK (nome IS NULL OR length(nome) BETWEEN 1 AND 80),

  confermato_at       timestamptz,
  disiscritto_at      timestamptz,

  -- Quando è partita l'ultima mail di conferma: non se ne manda un'altra
  -- prima di dieci minuti, anche se qualcuno insiste sul modulo.
  conferma_inviata_at timestamptz,

  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER iscritti_set_updated_at
  BEFORE UPDATE ON iscritti
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------------------------
-- annunciato_at — se una cosa è già stata detta agli iscritti
--
-- Nullo vuol dire «da annunciare». Vedi la migrazione 006.
-- --------------------------------------------------------------------------
ALTER TABLE works    ADD COLUMN annunciato_at timestamptz;
ALTER TABLE prodotti ADD COLUMN annunciato_at timestamptz;

-- --------------------------------------------------------------------------
-- invii — le newsletter mandate
--
-- Una riga per invio, con una fotografia di cosa conteneva: se domani
-- un'opera cambia titolo, l'invio di ieri dice ancora cosa è partito.
-- --------------------------------------------------------------------------
CREATE TABLE invii (
  id           integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  oggetto      text        NOT NULL,
  testo        text,
  -- [{ "tipo": "opera" | "stampa", "id", "title", "url" }]
  contenuto    jsonb       NOT NULL CONSTRAINT invii_contenuto_es_arreglo CHECK (jsonb_typeof(contenuto) = 'array'),
  destinatari  integer     NOT NULL DEFAULT 0,
  consegnati   integer     NOT NULL DEFAULT 0,
  stato        text        NOT NULL DEFAULT 'in corso'
               CONSTRAINT invii_stato_valido CHECK (stato IN ('in corso', 'inviato', 'errore')),
  created_at   timestamptz NOT NULL DEFAULT now()
);


-- --------------------------------------------------------------------------
-- testimonianze — le parole di chi ha commissionato un ritratto o
-- un'illustrazione. Escono nella pagina del servizio. Le scrive lei
-- dall'admin, copiandole da quello che le hanno scritto: mai inventate.
-- --------------------------------------------------------------------------
CREATE TABLE testimonianze (
  id         integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  servizio   text        NOT NULL REFERENCES servizi (slug) ON DELETE CASCADE,
  testo      text        NOT NULL CONSTRAINT testimonianze_testo_misura CHECK (length(trim(testo)) BETWEEN 1 AND 800),
  autore     text        NOT NULL CONSTRAINT testimonianze_autore_misura CHECK (length(trim(autore)) BETWEEN 1 AND 80),
  -- Una riga di contesto facoltativa: «ritratto di famiglia, 2025».
  dettaglio  text        CONSTRAINT testimonianze_dettaglio_misura CHECK (dettaglio IS NULL OR length(dettaglio) <= 80),
  -- Le stelle, solo quando la scrive chi ha commissionato, dal QR. Vedi la 024.
  voto       smallint    CONSTRAINT testimonianze_voto_valido CHECK (voto IS NULL OR voto BETWEEN 1 AND 5),
  -- L'invito da cui è arrivata; vuoto se l'ha copiata lei a mano.
  invito     integer     CONSTRAINT testimonianze_invito_key UNIQUE,
  -- La foto facoltativa di chi scrive dal QR: { url, width, height, publicId }. Vedi la 025.
  foto       jsonb,
  -- La voce in grande in fondo ad About: una in tutto il sito. Vedi la 026.
  in_evidenza boolean    NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX testimonianze_servizio ON testimonianze (servizio, created_at DESC);
CREATE UNIQUE INDEX testimonianze_una_in_evidenza ON testimonianze ((true)) WHERE in_evidenza;

-- --------------------------------------------------------------------------
-- sconti — gli sconti di stagione dello Shop. Vedi la migrazione 009.
-- --------------------------------------------------------------------------
CREATE TABLE sconti (
  id         integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  titolo     text        NOT NULL CONSTRAINT sconti_titolo_misura CHECK (length(trim(titolo)) BETWEEN 1 AND 80),
  -- Due righe facoltative sotto il titolo.
  testo      text        CONSTRAINT sconti_testo_misura CHECK (testo IS NULL OR length(testo) <= 400),
  -- La percentuale, intera: 20 vuol dire −20%.
  percentuale smallint   NOT NULL CONSTRAINT sconti_percentuale_valida CHECK (percentuale BETWEEN 1 AND 90),
  -- Il primo e l'ultimo giorno, compresi, con l'ora italiana.
  dal        date        NOT NULL,
  al         date        NOT NULL,
  -- Spento a mano: resta salvato ma non vale, anche dentro le sue date.
  attivo     boolean     NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sconti_date_in_ordine CHECK (al >= dal)
);

CREATE TRIGGER sconti_set_updated_at
  BEFORE UPDATE ON sconti
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Le stampe di uno sconto, nell'ordine in cui escono. Cancellare uno sconto o
-- una stampa toglie la riga, non il resto.
CREATE TABLE sconti_stampe (
  sconto_id   integer NOT NULL REFERENCES sconti (id) ON DELETE CASCADE,
  prodotto_id integer NOT NULL REFERENCES prodotti (id) ON DELETE CASCADE,
  posizione   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (sconto_id, prodotto_id)
);

-- ---------------------------------------------------------------------------
-- codici — i codici sconto che si scrivono nel carrello. Vedi la 010.
-- ---------------------------------------------------------------------------
-- Generali (BENZIBET98, uguale per tutti) e personali (uno per ordine, scritto
-- a mano sul biglietto del pacco, una volta sola). Non si sommano agli sconti
-- di stagione: valgono solo sulle stampe che non sono già scontate.
CREATE TABLE codici (
  id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Sempre in maiuscolo e senza spazi: chi lo scrive non deve indovinare come.
  codice      text        NOT NULL UNIQUE
              CONSTRAINT codici_codice_forma CHECK (codice ~ '^[A-Z0-9-]{3,30}$'),
  -- La percentuale, intera: 15 vuol dire −15%.
  percentuale smallint    NOT NULL CONSTRAINT codici_percentuale_valida CHECK (percentuale BETWEEN 1 AND 90),
  -- Spento a mano: resta salvato, con il conto degli usi, ma non vale.
  attivo      boolean     NOT NULL DEFAULT true,
  -- L'ultimo giorno in cui vale, compreso, con l'ora italiana. Vuoto: sempre.
  scade       date,
  -- Vale per un ordine solo: dopo il primo pagamento resta, segnato, e non vale più.
  monouso     boolean     NOT NULL DEFAULT false,
  -- Il codice personale del biglietto: l'ordine nel cui pacco va. Uno per
  -- ordine. Finché il pacco non parte la scadenza resta vuota; la fissa la
  -- spedizione, 90 giorni dopo, se lei non ne ha scelta un'altra.
  ordine_id   integer     UNIQUE REFERENCES ordini (id) ON DELETE SET NULL,
  -- L'ordine in cui un codice monouso è stato speso.
  usato_ordine_id integer REFERENCES ordini (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER codici_set_updated_at
  BEFORE UPDATE ON codici
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------------------------
-- magazzino — le stampe che ha nel cassetto
--
-- Solo per lei: il sito non lo legge, e una stampa a zero si vende lo stesso.
-- Una riga per stampa e formato; senza riga, quel formato non si conta. Le
-- copie che il sito conta davvero sono in prodotti.scorte. Vedi la 017.
-- --------------------------------------------------------------------------
CREATE TABLE magazzino (
  prodotto_id integer     NOT NULL REFERENCES prodotti (id) ON DELETE CASCADE,
  -- Il nome del formato, come in prodotti.formati.
  formato     text        NOT NULL,
  copie       integer     NOT NULL CONSTRAINT magazzino_copie_positive CHECK (copie >= 0),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (prodotto_id, formato)
);

-- --------------------------------------------------------------------------
-- vendite — il registro delle vendite fuori dal sito
--
-- In contanti, con bonifico o con SumUp, con il cliente, cosa ha comprato, se ha pagato
-- e se l'ha ricevuto. Le vendite del sito non stanno qui: si leggono da
-- `ordini`. spese — in cosa e quanto. Tutto in centesimi. Vedi la 018 e la 019.
-- --------------------------------------------------------------------------
CREATE TABLE vendite (
  id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Il numero dell'anno: V-2026-014. Non è l'id perché ricomincia a gennaio,
  -- e non si ricalcola perché cancellare una vendita non deve rinumerare le
  -- altre.
  anno        smallint    NOT NULL,
  numero      integer     NOT NULL,
  giorno      date        NOT NULL,
  nome        text        NOT NULL CONSTRAINT vendite_nome_misura CHECK (length(trim(nome)) BETWEEN 1 AND 120),
  email       text        CONSTRAINT vendite_email_misura CHECK (email IS NULL OR length(email) <= 200),
  telefono    text        CONSTRAINT vendite_telefono_misura CHECK (telefono IS NULL OR length(telefono) <= 40),
  cosa        text        NOT NULL CONSTRAINT vendite_cosa_misura CHECK (length(trim(cosa)) BETWEEN 1 AND 500),
  importo     integer     NOT NULL CONSTRAINT vendite_importo_positivo CHECK (importo > 0),
  canale      text        NOT NULL CONSTRAINT vendite_canale_valido CHECK (canale IN ('contanti', 'bonifico', 'sumup', 'paypal')),
  -- Il giorno in cui è arrivato il denaro. Vuoto: da incassare.
  pagato_il   date,
  consegna    text        NOT NULL CONSTRAINT vendite_consegna_valida CHECK (consegna IN ('mano', 'spedizione')),
  -- Il giorno in cui è partita o l'ha data in mano. Vuoto: ancora da fare.
  consegnato_il date,
  -- Le copie tolte dal magazzino con questa vendita, per rimetterle se la si
  -- cancella: [{ "prodotto_id": 12, "formato": "A4", "copie": 2 }].
  magazzino   jsonb       NOT NULL DEFAULT '[]'::jsonb
              CONSTRAINT vendite_magazzino_es_arreglo CHECK (jsonb_typeof(magazzino) = 'array'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vendite_numero_unico UNIQUE (anno, numero)
);

CREATE INDEX vendite_giorno ON vendite (giorno);

CREATE TRIGGER vendite_set_updated_at
  BEFORE UPDATE ON vendite
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE spese (
  id          integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  giorno      date        NOT NULL,
  descrizione text        NOT NULL CONSTRAINT spese_descrizione_misura CHECK (length(trim(descrizione)) BETWEEN 1 AND 200),
  importo     integer     NOT NULL CONSTRAINT spese_importo_positivo CHECK (importo > 0),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX spese_giorno ON spese (giorno);

-- --------------------------------------------------------------------------
-- inviti_recensione — il QR per chi ha comprato fuori dal sito: un prodotto,
-- un invio solo. Vedi la migrazione 023.
-- --------------------------------------------------------------------------
CREATE TABLE inviti_recensione (
  id         integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chiave     text        NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '')
             CONSTRAINT inviti_recensione_chiave_key UNIQUE,
  -- Un prodotto, o una categoria intera: il QR delle stampe vale per tutte (025).
  prodotto   integer     REFERENCES prodotti (id) ON DELETE CASCADE,
  categoria  text        REFERENCES categorie (slug) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  usato_at   timestamptz,
  CONSTRAINT inviti_recensione_un_soggetto CHECK (num_nonnulls(prodotto, categoria) = 1)
);

CREATE INDEX inviti_recensione_prodotto ON inviti_recensione (prodotto);
CREATE INDEX inviti_recensione_categoria ON inviti_recensione (categoria);

-- --------------------------------------------------------------------------
-- recensioni — le stelle e le parole di chi ha comprato, una per prodotto
-- per ordine, o una per invito. Vedi le migrazioni 020 e 023.
-- --------------------------------------------------------------------------
CREATE TABLE recensioni (
  id         integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ordine     integer     REFERENCES ordini (id) ON DELETE CASCADE,
  invito     integer     CONSTRAINT recensioni_invito_key UNIQUE
                         REFERENCES inviti_recensione (id) ON DELETE CASCADE,
  -- Di un prodotto, o di una categoria intera: le stampe si recensiscono
  -- tutte insieme (025).
  prodotto   integer     REFERENCES prodotti (id) ON DELETE CASCADE,
  categoria  text        REFERENCES categorie (slug) ON DELETE CASCADE,
  voto       smallint    NOT NULL CONSTRAINT recensioni_voto_valido CHECK (voto BETWEEN 1 AND 5),
  testo      text        NOT NULL CONSTRAINT recensioni_testo_misura CHECK (length(trim(testo)) BETWEEN 1 AND 1200),
  autore     text        NOT NULL CONSTRAINT recensioni_autore_misura CHECK (length(trim(autore)) BETWEEN 1 AND 60),
  -- La foto facoltativa: { url, width, height, publicId } su Cloudinary.
  foto       jsonb,
  -- La voce in grande in fondo ad About: una in tutto il sito. Vedi la 026.
  in_evidenza boolean    NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recensioni_una_per_prodotto UNIQUE (ordine, prodotto),
  CONSTRAINT recensioni_una_fonte CHECK (num_nonnulls(ordine, invito) = 1),
  CONSTRAINT recensioni_un_soggetto CHECK (num_nonnulls(prodotto, categoria) = 1)
);

CREATE INDEX recensioni_prodotto ON recensioni (prodotto, created_at DESC);
CREATE UNIQUE INDEX recensioni_una_per_categoria
  ON recensioni (ordine, categoria) WHERE categoria IS NOT NULL;
CREATE INDEX recensioni_categoria
  ON recensioni (categoria, created_at DESC) WHERE categoria IS NOT NULL;
CREATE UNIQUE INDEX recensioni_una_in_evidenza ON recensioni ((true)) WHERE in_evidenza;

-- --------------------------------------------------------------------------
-- inviti_testimonianza — il QR per chi ha commissionato un ritratto o
-- un'illustrazione: un servizio, un invio solo. Vedi la migrazione 024.
-- --------------------------------------------------------------------------
CREATE TABLE inviti_testimonianza (
  id         integer     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chiave     text        NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '')
             CONSTRAINT inviti_testimonianza_chiave_key UNIQUE,
  servizio   text        NOT NULL REFERENCES servizi (slug) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  usato_at   timestamptz
);

CREATE INDEX inviti_testimonianza_servizio ON inviti_testimonianza (servizio);

ALTER TABLE testimonianze
  ADD CONSTRAINT testimonianze_invito_fkey
  FOREIGN KEY (invito) REFERENCES inviti_testimonianza (id) ON DELETE SET NULL;

INSERT INTO codici (codice, percentuale) VALUES ('BENZIBET98', 15);


COMMIT;
