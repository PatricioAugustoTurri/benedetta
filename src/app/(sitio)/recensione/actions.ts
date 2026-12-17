"use server";

import { revalidatePath } from "next/cache";
import { borrarDeCloudinary, caricaFotoRecensione } from "@/lib/cloudinary";
import { enMB, MB } from "@/lib/limites";
import {
  MAX_RECENSIONE,
  scriviRecensioni,
  vociAperte,
  type Foto,
  type VoceRecensione,
} from "@/lib/recensioni";
import { invitoServizioUsato, MAX_TESTIMONIANZA, scriviTestimonianza } from "@/lib/testimonianze";

export type EsitoRecensione = {
  fatto?: boolean;
  errore?: string;
  /** Il motivo per campo: «autore», la chiave di una voce, o «foto-» e la chiave. */
  campi?: Record<string, string>;
};

const pulisci = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Quanto può pesare una foto quando arriva. Il modulo la rimpicciolisce sul
 * telefono prima di mandarla —di solito arriva sotto il mezzo mega—; questo
 * è il tetto per quella che, per qualche motivo, arriva intera.
 */
const MAX_FOTO = 2.5 * MB;

/** JPEG, PNG o WebP, a guardare i primi byte e non il nome o il tipo dichiarato. */
async function formatoFoto(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const webp =
    String.fromCharCode(b[0], b[1], b[2], b[3]) === "RIFF" && String.fromCharCode(b[8], b[9], b[10], b[11]) === "WEBP";
  return jpeg || png || webp;
}

/**
 * Il file della foto di un campo, se c'è e va bene; o il motivo per cui no.
 * Una foto è sempre facoltativa: un campo vuoto non è un errore.
 */
async function fotoDelCampo(
  formData: FormData,
  nome: string,
): Promise<{ file: File | null; errore?: undefined } | { errore: string }> {
  const f = formData.get(nome);
  if (!(f instanceof File) || f.size === 0) return { file: null };
  if (f.size > MAX_FOTO) return { errore: `Questa foto pesa ${enMB(f.size)}: scegline una più leggera.` };
  if (!(await formatoFoto(f))) return { errore: "Questa foto non si apre: prova con un’altra, in JPG o PNG." };
  return { file: f };
}

/**
 * Le recensioni di un ordine, tutte insieme. Una voce —un prodotto, o tutte
 * le stampe— senza stelle e senza testo si salta: si può recensire solo
 * quello che si vuole. Una con le stelle e senza parole, o al contrario, si
 * ferma e lo dice. La foto non serve mai.
 */
export async function inviaRecensioni(_previo: EsitoRecensione, formData: FormData): Promise<EsitoRecensione> {
  const chiave = String(formData.get("chiave") ?? "");
  const autore = pulisci(formData.get("autore"), MAX_RECENSIONE.autore);
  const campi: Record<string, string> = {};
  const voci: (Omit<VoceRecensione, "foto"> & { file: File | null })[] = [];

  for (const v of new Set(formData.getAll("voce").map(String))) {
    if (!/^(p\d+|c-[a-z0-9-]+)$/.test(v)) continue;
    const voto = Number(formData.get(`voto-${v}`) ?? 0);
    const testo = String(formData.get(`testo-${v}`) ?? "").trim().slice(0, MAX_RECENSIONE.testo);
    const foto = await fotoDelCampo(formData, `foto-${v}`);
    const file = foto.errore === undefined ? foto.file : null;
    if (!voto && !testo && !file && foto.errore === undefined) continue;
    if (!(voto >= 1 && voto <= 5)) campi[v] = "Scegli da 1 a 5 stelle.";
    else if (testo.length < 3) campi[v] = "Scrivi due parole su com’è.";
    if (foto.errore !== undefined) campi[`foto-${v}`] = foto.errore;
    if (!campi[v] && !campi[`foto-${v}`]) voci.push({ chiave: v, voto, testo, file });
  }
  if (autore.length < 2) campi.autore = "Scrivi il nome con cui firmare.";
  if (Object.keys(campi).length > 0) return { errore: "Manca qualcosa: è segnato più su.", campi };
  if (voci.length === 0) return { errore: "Dai le stelle ad almeno una voce." };

  const motivi = {
    chiave: "Questo link non è valido.",
    presto: "Potrai lasciare la recensione quando il pacco sarà partito.",
    rimborsato: "Quest’ordine è stato rimborsato: non si può recensire.",
    usata: "La recensione è già stata lasciata con questo link. Grazie!",
    niente: "Qui è già tutto recensito. Grazie!",
  };

  /*
    Le foto salgono prima di scrivere, perché la recensione le porta con sé.
    Prima però si guarda che il link sia ancora buono: una foto caricata per
    un link già usato resterebbe su Cloudinary senza nessuno che la mostri.
    Se poi la scrittura non va, si tolgono.
  */
  const caricate: Foto[] = [];
  try {
    const aperte = await vociAperte(chiave);
    if (!aperte.ok) return { errore: motivi[aperte.motivo] };
    const daScrivere = voci.filter((v) => aperte.chiavi.has(v.chiave));
    if (daScrivere.length === 0) return { errore: motivi.niente };

    const pronte: VoceRecensione[] = [];
    for (const { file, ...v } of daScrivere) {
      let foto: Foto | null = null;
      if (file) {
        try {
          foto = await caricaFotoRecensione(file);
          caricate.push(foto);
        } catch (e) {
          console.error("Recensioni: foto non caricata.", e);
          await Promise.all(caricate.map((f) => borrarDeCloudinary(f.publicId)));
          return {
            errore: "La foto non è salita. Riprova, o togli la foto e manda solo le parole.",
            campi: { [`foto-${v.chiave}`]: "Non è salita." },
          };
        }
      }
      pronte.push({ ...v, foto });
    }

    const esito = await scriviRecensioni(chiave, autore, pronte);
    if (!esito.ok) {
      await Promise.all(caricate.map((f) => borrarDeCloudinary(f.publicId)));
      return { errore: motivi[esito.motivo] };
    }
  } catch (e) {
    console.error("Recensioni: non salvate.", e);
    await Promise.all(caricate.map((f) => borrarDeCloudinary(f.publicId)));
    return { errore: "Non sono riuscita a salvarle. Riprova fra poco." };
  }

  // La pagina del prodotto si fa a ogni visita; il resto dello Shop si
  // rifà ogni cinque minuti. Rifarlo adesso costa poco e non lascia dubbi.
  revalidatePath("/shop", "layout");
  revalidatePath("/studio");
  return { fatto: true };
}

/**
 * La testimonianza di chi ha commissionato un ritratto o un'illustrazione,
 * dal QR che lei gli ha dato. Stelle, testo e firma servono; il dettaglio
 * («regalo per i nonni, 2026») e la foto no. Esce subito nella pagina del
 * servizio.
 */
export async function inviaTestimonianza(_previo: EsitoRecensione, formData: FormData): Promise<EsitoRecensione> {
  const chiave = String(formData.get("chiave") ?? "");
  const voto = Number(formData.get("voto") ?? 0);
  const testo = String(formData.get("testo") ?? "").trim().slice(0, MAX_TESTIMONIANZA.testo);
  const autore = pulisci(formData.get("autore"), MAX_TESTIMONIANZA.autore);
  const dettaglio = pulisci(formData.get("dettaglio"), MAX_TESTIMONIANZA.dettaglio);

  const campi: Record<string, string> = {};
  if (!(voto >= 1 && voto <= 5)) campi.voto = "Scegli da 1 a 5 stelle.";
  if (testo.length < 3) campi.testo = "Scrivi due parole su com’è andata.";
  if (autore.length < 2) campi.autore = "Scrivi il nome con cui firmare.";
  const scelta = await fotoDelCampo(formData, "foto");
  if (scelta.errore !== undefined) campi.foto = scelta.errore;
  const file = scelta.errore === undefined ? scelta.file : null;
  if (Object.keys(campi).length > 0) return { errore: "Manca qualcosa: è segnato più su.", campi };

  const motivi = {
    usata: "Questo QR è già stato usato: vale per una volta sola. Grazie!",
    chiave: "Questo link non è valido.",
  };
  // Come per le recensioni: la foto sale solo se il QR è ancora buono, e
  // se poi la scrittura non va si toglie.
  let foto: Foto | null = null;
  try {
    const usato = await invitoServizioUsato(chiave);
    if (usato === null) return { errore: motivi.chiave };
    if (usato) return { errore: motivi.usata };
    if (file) {
      try {
        foto = await caricaFotoRecensione(file);
      } catch (e) {
        console.error("Testimonianze: foto non caricata.", e);
        return {
          errore: "La foto non è salita. Riprova, o togli la foto e manda solo le parole.",
          campi: { foto: "Non è salita." },
        };
      }
    }
    const esito = await scriviTestimonianza(chiave, { voto, testo, autore, dettaglio: dettaglio || null, foto });
    if (!esito.ok) {
      if (foto) await borrarDeCloudinary(foto.publicId);
      return { errore: motivi[esito.motivo] };
    }
    revalidatePath(`/shop/${esito.servizio}`);
    revalidatePath(`/admin/shop/servizi/${esito.servizio}`);
    revalidatePath("/studio");
  } catch (e) {
    console.error("Testimonianze: non salvata.", e);
    if (foto) await borrarDeCloudinary(foto.publicId);
    return { errore: "Non sono riuscita a salvarla. Riprova fra poco." };
  }
  return { fatto: true };
}
