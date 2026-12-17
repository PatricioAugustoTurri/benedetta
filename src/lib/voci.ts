import { prodottoHref } from "@/data/shop";
import { query, transaction } from "@/lib/db";
import { leggiFoto, type Foto } from "@/lib/foto";
import { INSIEME } from "@/lib/recensioniInsieme";

/**
 * Le voci di About: tutte le parole di chi ha comprato o commissionato
 * —le recensioni dello Shop e le testimonianze dei servizi— in una lista
 * sola, sotto «Dicono di me» (cliente, 2026-12-17).
 *
 * Una sta in grande. La sceglie lei dall'admin (`in_evidenza`, migrazione
 * 026), una in tutto il sito. Se non ne ha scelta nessuna —o quella scelta
 * è stata cancellata— sale la più recente che si regge in grande da sola:
 * cinque stelle, o copiata a mano da lei, e corta abbastanza.
 *
 * Qui si legge per conto proprio, senza toccare le query delle pagine dello
 * Shop: se la 026 non c'è ancora, la colonna manca solo qui, e nessuna voce
 * è in evidenza.
 */

export type TipoVoce = "recensione" | "testimonianza";

export type Voce = {
  /** «r12», «t4»: unica fra le due tabelle. */
  chiave: string;
  tipo: TipoVoce;
  id: number;
  testo: string;
  autore: string;
  /** Le stelle; nessuna per le testimonianze copiate a mano. */
  voto: number | null;
  dettaglio: string | null;
  foto: Foto | null;
  /** Di cosa parla, e dove portare. Senza pagina —una bozza, una categoria spenta—, solo il nome. */
  di: { title: string; href: string | null } | null;
  creata: Date;
  inEvidenza: boolean;
};

/** Oltre questa misura una voce non si regge in grande, se non l'ha scelta lei. */
export const MISURA_IN_GRANDE = 280;

const chiave = (tipo: TipoVoce, id: number) => `${tipo === "recensione" ? "r" : "t"}${id}`;

const SQL_RECENSIONI = (evidenza: string) => `
  SELECT r.id, r.voto, r.testo, r.autore, r.foto, r.created_at, r.categoria, ${evidenza} AS in_evidenza,
         p.title AS p_title, p.slug AS p_slug, p.categoria AS p_categoria, p.pubblicato AS p_pubblicato,
         c.visibile AS c_visibile
    FROM recensioni r
    LEFT JOIN prodotti p ON p.id = r.prodotto
    LEFT JOIN categorie c ON c.slug = coalesce(r.categoria, p.categoria)`;

const SQL_TESTIMONIANZE = (evidenza: string) => `
  SELECT t.id, t.voto, t.testo, t.autore, t.dettaglio, t.foto, t.created_at, t.servizio, ${evidenza} AS in_evidenza,
         s.title AS s_title, c.visibile AS c_visibile
    FROM testimonianze t
    JOIN servizi s ON s.slug = t.servizio
    LEFT JOIN categorie c ON c.slug = t.servizio`;

/** Prima con la colonna della 026, poi senza; con il database giù, niente. */
const leggi = (sql: (evidenza: string) => string) =>
  query<Record<string, unknown>>(sql("in_evidenza"))
    .catch(() => query<Record<string, unknown>>(sql("false")))
    .catch(() => []);

function daRecensione(r: Record<string, unknown>): Voce {
  const id = Number(r.id);
  const visibile = r.c_visibile !== false;
  let di: Voce["di"] = null;
  if (r.p_slug != null) {
    di = {
      title: String(r.p_title),
      href:
        r.p_pubblicato && visibile
          ? prodottoHref({ categoria: String(r.p_categoria), slug: String(r.p_slug) })
          : null,
    };
  } else if (r.categoria != null) {
    const cat = String(r.categoria);
    di = { title: INSIEME[cat] ?? cat, href: visibile ? `/shop/${cat}` : null };
  }
  return {
    chiave: chiave("recensione", id),
    tipo: "recensione",
    id,
    testo: String(r.testo),
    autore: String(r.autore),
    voto: Number(r.voto),
    dettaglio: null,
    foto: leggiFoto(r.foto),
    di,
    creata: new Date(String(r.created_at)),
    inEvidenza: r.in_evidenza === true,
  };
}

function daTestimonianza(r: Record<string, unknown>): Voce {
  const id = Number(r.id);
  return {
    chiave: chiave("testimonianza", id),
    tipo: "testimonianza",
    id,
    testo: String(r.testo),
    autore: String(r.autore),
    voto: r.voto == null ? null : Number(r.voto),
    dettaglio: r.dettaglio ? String(r.dettaglio) : null,
    foto: leggiFoto(r.foto),
    di: { title: String(r.s_title), href: r.c_visibile !== false ? `/shop/${String(r.servizio)}` : null },
    creata: new Date(String(r.created_at)),
    inEvidenza: r.in_evidenza === true,
  };
}

/** Una che si regge in grande da sola: cinque stelle o scelta da lei a mano, e corta. */
const reggeInGrande = (v: Voce) => (v.voto === null || v.voto === 5) && v.testo.length <= MISURA_IN_GRANDE;

/** Tutte, dalla più recente, con quella in grande fuori dalla lista. */
export async function vociPerAbout(): Promise<{ evidenza: Voce | null; altre: Voce[] }> {
  const [recensioni, testimonianze] = await Promise.all([leggi(SQL_RECENSIONI), leggi(SQL_TESTIMONIANZE)]);
  const tutte = [...recensioni.map(daRecensione), ...testimonianze.map(daTestimonianza)].sort(
    (a, b) => b.creata.getTime() - a.creata.getTime(),
  );
  const evidenza = tutte.find((v) => v.inEvidenza) ?? tutte.find(reggeInGrande) ?? null;
  return { evidenza, altre: tutte.filter((v) => v !== evidenza) };
}

/** La chiave di quella scelta da lei, per l'admin. Null se non ne ha scelta nessuna. */
export async function chiaveInEvidenza(): Promise<string | null> {
  const rows = await query<{ tipo: TipoVoce; id: number }>(
    `SELECT 'recensione' AS tipo, id FROM recensioni WHERE in_evidenza
     UNION ALL
     SELECT 'testimonianza', id FROM testimonianze WHERE in_evidenza
     LIMIT 1`,
  ).catch(() => []);
  return rows[0] ? chiave(rows[0].tipo, Number(rows[0].id)) : null;
}

/**
 * La mette in grande in About. Una in tutto il sito: prima si spengono le
 * altre, in tutte e due le tabelle, nella stessa transazione.
 */
export async function mettiInEvidenza(tipo: TipoVoce, id: number): Promise<void> {
  await transaction(async (run) => {
    await run(`UPDATE recensioni SET in_evidenza = false WHERE in_evidenza`);
    await run(`UPDATE testimonianze SET in_evidenza = false WHERE in_evidenza`);
    await run(
      tipo === "recensione"
        ? `UPDATE recensioni SET in_evidenza = true WHERE id = $1`
        : `UPDATE testimonianze SET in_evidenza = true WHERE id = $1`,
      [id],
    );
  });
}

/** Nessuna scelta: About torna a scegliere da sola. */
export async function togliEvidenza(): Promise<void> {
  await transaction(async (run) => {
    await run(`UPDATE recensioni SET in_evidenza = false WHERE in_evidenza`);
    await run(`UPDATE testimonianze SET in_evidenza = false WHERE in_evidenza`);
  });
}
