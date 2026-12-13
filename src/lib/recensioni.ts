import { getCategoria } from "@/lib/categorie";
import { query } from "@/lib/db";
import { prodottoHref } from "@/data/shop";
import { prodottiPerSlug, type Prodotto } from "@/lib/prodotti";
import { INSIEME, siRecensisceInsieme } from "@/lib/recensioniInsieme";
import { leggiFoto, type Foto } from "@/lib/foto";

export type { Foto };

/**
 * Le recensioni di chi ha comprato.
 *
 * Senza account: la porta è la chiave dell'ordine, nel link
 * /recensione/<chiave> che arriva solo a chi ha pagato —nella mail di
 * spedizione, o in quella che lei manda dall'ordine—. Si recensiscono i
 * prodotti di quell'ordine, e solo quando il pacco è partito o è stato
 * ritirato: prima non c'è niente da raccontare.
 *
 * Le stampe no: si recensiscono tutte insieme, come categoria (cliente,
 * 2026-12-13). Chi compra stampe ne prende quasi sempre più d'una, e la
 * recensione è una sola per tutte; la pagina di ogni stampa le mostra
 * tutte, comprese quelle scritte prima su una stampa sola (vedi la 025).
 *
 * Il link vale per un invio solo: quello che si lascia vuoto quella volta
 * non si recensisce più (vedi la 021).
 *
 * Chi ha comprato fuori dal sito —al mercato, in negozio— non ha un ordine:
 * lei gli dà un invito, un QR che apre la stessa pagina su un prodotto solo,
 * o su tutte le stampe, e vale anche lui per un invio (vedi la 023). La
 * chiave ha la stessa forma di quella di un ordine, e la pagina cerca prima
 * fra gli ordini.
 *
 * Ogni recensione può portare una foto: dove l'ha appesa, in che cornice.
 *
 * Le opere dell'archivio non si recensiscono: non si comprano.
 *
 * Escono subito nella pagina del prodotto. Lei le può cancellare dall'admin,
 * o togliere solo la foto, non riscriverle.
 */

export const MAX_RECENSIONE = { testo: 1200, autore: 60 } as const;

export { siRecensisceInsieme };


export type Recensione = {
  id: number;
  /** Di un prodotto solo, o di una categoria intera: uno dei due. */
  prodotto: number | null;
  categoria: string | null;
  voto: number;
  testo: string;
  autore: string;
  creata: Date;
  foto: Foto | null;
  /**
   * Il prodotto di una recensione scritta su uno solo, per dire di quale
   * parla dove si vedono tutte insieme.
   */
  di: { title: string; href: string | null } | null;
};

export type Riepilogo = { media: number; numero: number };

/**
 * Quello che si recensisce, per la pagina del link: un prodotto, o una
 * categoria intera con i prodotti suoi che c'erano nell'ordine.
 */
export type VoceDaRecensire = {
  /** Il nome dei campi nel modulo: «p12», o «c-stampe». */
  chiave: string;
  titolo: string;
  href: string;
  /** Per le miniature. Una categoria da un QR dato a mano non ne ha. */
  prodotti: Prodotto[];
  recensione: Recensione | null;
};

export type OrdineDaRecensire =
  | { stato: "nessuno" }
  /** Pagato ma non ancora partito o ritirato. */
  | { stato: "presto"; id: number; nome: string | null }
  | { stato: "rimborsato"; id: number }
  | {
      stato: "aperto";
      /** L'ordine, o l'invito quando `dalVivo`. */
      id: number;
      nome: string | null;
      voci: VoceDaRecensire[];
      /** Le recensioni già lasciate con questo link, anche quelle di prima della 025. */
      fatte: Recensione[];
      /** Il link è già stato usato: non si scrive più niente. */
      usata: boolean;
      /** Un invito dato a mano, non un ordine del sito: una voce, nessun nome. */
      dalVivo: boolean;
    };

/** Le colonne di una recensione, con il prodotto di cui parla se è di uno solo. */
const COLONNE = `r.id, r.prodotto, r.categoria, r.voto, r.testo, r.autore, r.foto, r.created_at,
                 p.title AS p_title, p.slug AS p_slug, p.categoria AS p_categoria, p.pubblicato AS p_pubblicato`;
const DA = `recensioni r LEFT JOIN prodotti p ON p.id = r.prodotto`;


function hydrate(r: Record<string, unknown>): Recensione {
  return {
    id: Number(r.id),
    prodotto: r.prodotto == null ? null : Number(r.prodotto),
    categoria: r.categoria == null ? null : String(r.categoria),
    voto: Number(r.voto),
    testo: String(r.testo),
    autore: String(r.autore),
    creata: new Date(String(r.created_at)),
    foto: leggiFoto(r.foto),
    di:
      r.p_slug == null
        ? null
        : {
            title: String(r.p_title),
            // Una bozza non ha una pagina dove portare.
            href: r.p_pubblicato ? prodottoHref({ categoria: String(r.p_categoria), slug: String(r.p_slug) }) : null,
          },
  };
}

/** La chiave è esadecimale e di 32 caratteri: tutto il resto non arriva nemmeno al database. */
const chiaveValida = (c: string) => /^[0-9a-f]{32}$/.test(c);

/** Il nome di battesimo, per salutare e per proporre l'autore. */
export const nomeProprio = (nome: string | null) => nome?.trim().split(/\s+/)[0] || null;

const chiaveDi = (r: Pick<Recensione, "prodotto" | "categoria">) =>
  r.categoria ? `c-${r.categoria}` : `p${r.prodotto}`;

/**
 * Le voci di una lista di prodotti: uno per uno, tranne quelli delle
 * categorie che si recensiscono insieme, che diventano una voce sola nel
 * punto dove compare il primo.
 */
function vociDi(prodotti: Prodotto[], fatte: Recensione[]): VoceDaRecensire[] {
  const perChiave = new Map(fatte.map((r) => [chiaveDi(r), r]));
  const voci: VoceDaRecensire[] = [];
  for (const p of prodotti) {
    if (siRecensisceInsieme(p.categoria)) {
      const chiave = `c-${p.categoria}`;
      const gia = voci.find((v) => v.chiave === chiave);
      if (gia) gia.prodotti.push(p);
      else
        voci.push({
          chiave,
          titolo: INSIEME[p.categoria],
          href: `/shop/${p.categoria}`,
          prodotti: [p],
          recensione: perChiave.get(chiave) ?? null,
        });
    } else {
      const chiave = `p${p.id}`;
      voci.push({ chiave, titolo: p.title, href: prodottoHref(p), prodotti: [p], recensione: perChiave.get(chiave) ?? null });
    }
  }
  return voci;
}

/* ------------------------------------------------------------- per chi compra */

export async function ordinePerChiave(chiave: string): Promise<OrdineDaRecensire> {
  if (!chiaveValida(chiave)) return { stato: "nessuno" };
  const rows = await query<Record<string, unknown>>(
    `SELECT id, nome, stato, righe, recensione_usata_at FROM ordini WHERE recensione_chiave = $1`,
    [chiave],
  );
  const o = rows[0];
  if (!o) return invitoPerChiave(chiave);
  const id = Number(o.id);
  const nome = o.nome ? String(o.nome) : null;
  if (o.stato === "rimborsato") return { stato: "rimborsato", id };
  if (o.stato !== "spedito") return { stato: "presto", id, nome };

  // Gli slug delle righe, senza ripetizioni: due formati della stessa stampa
  // sono un prodotto solo. Un prodotto tolto dallo Shop non ha più una
  // pagina dove la recensione possa uscire, e quindi non si propone.
  const righe = Array.isArray(o.righe) ? (o.righe as { slug?: unknown }[]) : [];
  const slugs = [...new Set(righe.map((r) => String(r.slug ?? "")).filter(Boolean))];
  const [prodotti, fatte] = await Promise.all([
    prodottiPerSlug(slugs),
    query<Record<string, unknown>>(`SELECT ${COLONNE} FROM ${DA} WHERE r.ordine = $1 ORDER BY r.id`, [id]),
  ]);
  const inOrdine = slugs
    .map((s) => prodotti.find((p) => p.slug === s))
    .filter((p): p is Prodotto => Boolean(p));
  const recensioni = fatte.map(hydrate);

  return {
    stato: "aperto",
    id,
    nome,
    voci: vociDi(inOrdine, recensioni),
    fatte: recensioni,
    usata: o.recensione_usata_at != null,
    dalVivo: false,
  };
}

/**
 * Un invito: il prodotto o la categoria per cui è stato fatto, se c'è
 * ancora, e la recensione se l'ha già lasciata. Un invito fatto per una
 * stampa sola prima della 025 —una cartolina già stampata— apre la
 * recensione di tutte le stampe. Prima della 023 la tabella non c'è, e
 * nessuna chiave porta da nessuna parte.
 */
async function invitoPerChiave(chiave: string): Promise<OrdineDaRecensire> {
  const rows = await query<Record<string, unknown>>(
    `SELECT i.id, i.usato_at, i.categoria, p.slug
       FROM inviti_recensione i LEFT JOIN prodotti p ON p.id = i.prodotto
      WHERE i.chiave = $1`,
    [chiave],
  ).catch(() => []);
  const i = rows[0];
  if (!i) return { stato: "nessuno" };
  const id = Number(i.id);
  const fatte = (
    await query<Record<string, unknown>>(`SELECT ${COLONNE} FROM ${DA} WHERE r.invito = $1`, [id])
  ).map(hydrate);

  let voci: VoceDaRecensire[] = [];
  if (i.categoria != null) {
    const c = await getCategoria(String(i.categoria));
    if (c && siRecensisceInsieme(c.slug)) {
      const chiaveVoce = `c-${c.slug}`;
      voci = [
        {
          chiave: chiaveVoce,
          titolo: INSIEME[c.slug],
          href: `/shop/${c.slug}`,
          prodotti: [],
          recensione: fatte.find((r) => chiaveDi(r) === chiaveVoce) ?? null,
        },
      ];
    }
  } else if (i.slug != null) {
    voci = vociDi(await prodottiPerSlug([String(i.slug)]), fatte);
  }

  return { stato: "aperto", id, nome: null, voci, fatte, usata: i.usato_at != null, dalVivo: true };
}

export type VoceRecensione = { chiave: string; voto: number; testo: string; foto: Foto | null };

export type EsitoScrittura =
  | { ok: true; scritte: number }
  | { ok: false; motivo: "chiave" | "presto" | "rimborsato" | "usata" | "niente" };

/** La chiave di una voce, nelle due colonne della tabella. */
function soggetto(chiave: string): { prodotto: number | null; categoria: string | null } {
  return chiave.startsWith("c-")
    ? { prodotto: null, categoria: chiave.slice(2) }
    : { prodotto: Number(chiave.slice(1)), categoria: null };
}

/**
 * Le voci che questo link può ancora recensire. Lo usa anche l'azione,
 * prima di caricare le foto: una foto per una voce che poi non si scrive
 * resterebbe su Cloudinary senza nessuno che la mostri.
 */
export async function vociAperte(chiave: string): Promise<
  { ok: true; chiavi: Set<string> } | { ok: false; motivo: "chiave" | "presto" | "rimborsato" | "usata" }
> {
  const ordine = await ordinePerChiave(chiave);
  if (ordine.stato === "nessuno") return { ok: false, motivo: "chiave" };
  if (ordine.stato === "presto") return { ok: false, motivo: "presto" };
  if (ordine.stato === "rimborsato") return { ok: false, motivo: "rimborsato" };
  if (ordine.usata) return { ok: false, motivo: "usata" };
  return { ok: true, chiavi: new Set(ordine.voci.filter((v) => !v.recensione).map((v) => v.chiave)) };
}

/**
 * Scrive le recensioni di un ordine. La chiave si ricontrolla qui, non solo
 * nella pagina: un'azione si può chiamare anche senza passare dal modulo.
 * Una voce che non è nell'ordine si ignora.
 *
 * Segnare il link come usato e scrivere le recensioni è una frase SQL sola:
 * l'UPDATE prende la riga dell'ordine solo se il link è ancora libero, e
 * l'INSERT scrive solo se l'UPDATE l'ha presa. Due invii nello stesso
 * istante —due schede, un doppio clic— si mettono in fila sul lock della
 * riga, e il secondo trova il link già usato e non scrive niente.
 */
export async function scriviRecensioni(
  chiave: string,
  autore: string,
  voci: VoceRecensione[],
): Promise<EsitoScrittura> {
  const ordine = await ordinePerChiave(chiave);
  if (ordine.stato === "nessuno") return { ok: false, motivo: "chiave" };
  if (ordine.stato === "presto") return { ok: false, motivo: "presto" };
  if (ordine.stato === "rimborsato") return { ok: false, motivo: "rimborsato" };
  if (ordine.usata) return { ok: false, motivo: "usata" };

  const ammesse = new Set(ordine.voci.filter((v) => !v.recensione).map((v) => v.chiave));
  const valide = voci
    .filter((v) => ammesse.has(v.chiave))
    .map((v) => ({ ...soggetto(v.chiave), voto: v.voto, testo: v.testo, foto: v.foto }));
  if (valide.length === 0) return { ok: false, motivo: "niente" };

  // Lo stesso, per un invito: una voce sola, nessun ordine.
  if (ordine.dalVivo) {
    const [v] = valide;
    const scritte = await query<{ id: number }>(
      `WITH presa AS (
         UPDATE inviti_recensione SET usato_at = now()
          WHERE id = $1 AND usato_at IS NULL
         RETURNING id
       )
       INSERT INTO recensioni (invito, prodotto, categoria, voto, testo, autore, foto)
       SELECT presa.id, $2::int, $3::text, $4::smallint, $5::text, $6::text, $7::jsonb FROM presa
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [ordine.id, v.prodotto, v.categoria, v.voto, v.testo, autore, v.foto ? JSON.stringify(v.foto) : null],
    );
    if (scritte.length === 0) return { ok: false, motivo: "usata" };
    return { ok: true, scritte: scritte.length };
  }

  const rows = await query<{ id: number }>(
    `WITH presa AS (
       UPDATE ordini SET recensione_usata_at = now()
        WHERE id = $1 AND recensione_usata_at IS NULL
       RETURNING id
     )
     INSERT INTO recensioni (ordine, prodotto, categoria, voto, testo, autore, foto)
     SELECT presa.id, v.prodotto, v.categoria, v.voto, v.testo, $2, v.foto
       FROM presa,
            jsonb_to_recordset($3::jsonb) AS v(prodotto integer, categoria text, voto smallint, testo text, foto jsonb)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [ordine.id, autore, JSON.stringify(valide)],
  );
  if (rows.length === 0) return { ok: false, motivo: "usata" };
  return { ok: true, scritte: rows.length };
}

/* ---------------------------------------------------------------- sul sito */

/**
 * Le recensioni da mostrare nella pagina di un prodotto, dalla più recente.
 * Per una stampa sono quelle di tutte le stampe: le nuove, scritte sulla
 * categoria, e le vecchie, scritte su una stampa sola. Senza tabella
 * —prima della 020— o con il database giù, nessuna: la pagina del prodotto
 * non deve cadere per questo.
 */
export async function recensioniDelProdotto(p: Pick<Prodotto, "id" | "categoria">): Promise<Recensione[]> {
  const insieme = siRecensisceInsieme(p.categoria);
  const rows = await query<Record<string, unknown>>(
    insieme
      ? `SELECT ${COLONNE} FROM ${DA}
          WHERE r.categoria = $1 OR p.categoria = $1
          ORDER BY r.created_at DESC`
      : `SELECT ${COLONNE} FROM ${DA} WHERE r.prodotto = $1 ORDER BY r.created_at DESC`,
    [insieme ? p.categoria : p.id],
  ).catch(() => []);
  return rows.map(hydrate);
}

export function riepilogo(lista: { voto: number }[]): Riepilogo {
  if (lista.length === 0) return { media: 0, numero: 0 };
  return { media: lista.reduce((s, r) => s + r.voto, 0) / lista.length, numero: lista.length };
}

/* ----------------------------------------------------------------- l'admin */

/**
 * `ordine` è vuoto per una recensione lasciata con un invito: chi l'ha
 * scritta ha comprato fuori dal sito. `titolo` è il prodotto, o la categoria
 * per quelle scritte su tutte le stampe.
 */
export type RecensioneAdmin = Recensione & { ordine: number | null; titolo: string };

export async function listRecensioni(): Promise<RecensioneAdmin[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT ${COLONNE}, r.ordine FROM ${DA} ORDER BY r.created_at DESC`,
  ).catch(() => []);
  return rows.map((r) => {
    const rec = hydrate(r);
    return {
      ...rec,
      ordine: r.ordine == null ? null : Number(r.ordine),
      titolo: rec.di?.title ?? (rec.categoria ? (INSIEME[rec.categoria] ?? rec.categoria) : ""),
    };
  });
}

/** Cancella una recensione e restituisce la sua foto, da togliere anche da Cloudinary. */
export async function cancellaRecensione(id: number): Promise<Foto | null> {
  const rows = await query<{ foto: unknown }>(`DELETE FROM recensioni WHERE id = $1 RETURNING foto`, [id]);
  return leggiFoto(rows[0]?.foto);
}

/** Toglie solo la foto: le parole restano. Restituisce la foto tolta. */
export async function togliFotoRecensione(id: number): Promise<Foto | null> {
  const rows = await query<{ foto: unknown }>(
    `UPDATE recensioni r SET foto = NULL FROM (SELECT id, foto FROM recensioni WHERE id = $1 FOR UPDATE) prima
      WHERE r.id = prima.id RETURNING prima.foto`,
    [id],
  );
  return leggiFoto(rows[0]?.foto);
}

/**
 * Per ogni ordine: la chiave, quando lei ha chiesto la recensione, se il link
 * è già stato usato e quante recensioni ne sono uscite.
 */
export type StatoRecensioneOrdine = { chiave: string; chiesta: Date | null; usata: boolean; lasciate: number };

export async function statoRecensioniOrdini(): Promise<Map<number, StatoRecensioneOrdine>> {
  const rows = await query<Record<string, unknown>>(
    `SELECT o.id, o.recensione_chiave, o.recensione_chiesta_at, o.recensione_usata_at,
            (SELECT count(*) FROM recensioni r WHERE r.ordine = o.id)::int AS lasciate
       FROM ordini o`,
  ).catch(() => []);
  return new Map(
    rows.map((r) => [
      Number(r.id),
      {
        chiave: String(r.recensione_chiave),
        chiesta: r.recensione_chiesta_at ? new Date(String(r.recensione_chiesta_at)) : null,
        usata: r.recensione_usata_at != null,
        lasciate: Number(r.lasciate),
      },
    ]),
  );
}

/** La chiave di un ordine, per il link della mail. Null prima della 020. */
export async function chiaveRecensione(ordine: number): Promise<string | null> {
  const rows = await query<{ recensione_chiave: string }>(
    `SELECT recensione_chiave FROM ordini WHERE id = $1`,
    [ordine],
  ).catch(() => []);
  return rows[0]?.recensione_chiave ?? null;
}

export async function segnaRecensioneChiesta(ordine: number): Promise<void> {
  await query(`UPDATE ordini SET recensione_chiesta_at = now() WHERE id = $1`, [ordine]);
}

/**
 * Gli ordini a cui chiedere la recensione tutti insieme: consegnati, mai
 * chiesta, con il link ancora da usare. Uno per persona —il più recente— perché chi ha
 * comprato tre volte non riceva tre mail uguali; `fratelli` sono gli altri
 * suoi ordini nella stessa situazione, da segnare come chiesti con lui.
 */
export type DaChiedere = { id: number; email: string; fratelli: number[] };

export async function ordiniDaChiedere(): Promise<DaChiedere[]> {
  const rows = await query<{ id: number; email: string }>(
    `SELECT o.id, lower(o.email) AS email FROM ordini o
      WHERE o.stato = 'spedito' AND o.recensione_chiesta_at IS NULL
        AND o.recensione_usata_at IS NULL
      ORDER BY o.created_at DESC`,
  ).catch(() => []);
  const perEmail = new Map<string, DaChiedere>();
  for (const r of rows) {
    const c = perEmail.get(r.email);
    if (c) c.fratelli.push(Number(r.id));
    else perEmail.set(r.email, { id: Number(r.id), email: r.email, fratelli: [] });
  }
  return [...perEmail.values()];
}

export async function segnaRecensioniChieste(ordini: number[]): Promise<void> {
  await query(`UPDATE ordini SET recensione_chiesta_at = now() WHERE id = ANY($1::int[])`, [ordini]);
}

export const linkRecensione = (origine: string, chiave: string) => `${origine}/recensione/${chiave}`;

/* ----------------------------------------------------------- gli inviti */

/** Quanti inviti si possono fare in una volta: un foglio A4 ne porta quattro. */
export const MAX_INVITI = 4;

/** Per chi è un invito: un prodotto, o una categoria che si recensisce insieme. */
export type SoggettoInvito = { prodotto: number } | { categoria: string };

/** Crea `quanti` inviti e ne restituisce le chiavi. */
export async function creaInviti(per: SoggettoInvito, quanti: number): Promise<string[]> {
  const n = Math.max(1, Math.min(MAX_INVITI, Math.floor(quanti)));
  const rows = await query<{ chiave: string }>(
    `INSERT INTO inviti_recensione (prodotto, categoria)
     SELECT $1::int, $2::text FROM generate_series(1, $3)
     RETURNING chiave`,
    ["prodotto" in per ? per.prodotto : null, "categoria" in per ? per.categoria : null, n],
  );
  return rows.map((r) => r.chiave);
}

/** Per la scheda: quanti QR ha dato e quanti sono tornati come recensione. */
export type ContoInviti = { dati: number; usati: number };

/**
 * Quelli di una categoria contano anche i QR fatti prima della 025 per una
 * stampa sola: sono cartoline delle stampe anche loro.
 */
export async function contaInviti(per: SoggettoInvito): Promise<ContoInviti | null> {
  const rows = await query<{ dati: number; usati: number }>(
    "prodotto" in per
      ? `SELECT count(*)::int AS dati, count(usato_at)::int AS usati
           FROM inviti_recensione WHERE prodotto = $1`
      : `SELECT count(*)::int AS dati, count(i.usato_at)::int AS usati
           FROM inviti_recensione i LEFT JOIN prodotti p ON p.id = i.prodotto
          WHERE i.categoria = $1 OR p.categoria = $1`,
    ["prodotto" in per ? per.prodotto : per.categoria],
  ).catch(() => null);
  return rows?.[0] ?? null;
}

/** Se l'invito di questa chiave è già stato usato. Null se la chiave non è di un invito. */
export async function invitoUsato(chiave: string): Promise<boolean | null> {
  if (!chiaveValida(chiave)) return null;
  const rows = await query<{ usato: boolean }>(
    `SELECT usato_at IS NOT NULL AS usato FROM inviti_recensione WHERE chiave = $1`,
    [chiave],
  ).catch(() => []);
  return rows[0]?.usato ?? null;
}
