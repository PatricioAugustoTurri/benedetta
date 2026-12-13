"use client";

import Image from "@/components/Immagine";
import { startTransition, useActionState, useCallback, useId, useRef, useState } from "react";
import { CONTROL, LABEL } from "@/components/campo";
import { inviaRecensioni, type EsitoRecensione } from "../actions";
import CampoFoto from "./CampoFoto";
import SceltaStelle from "./SceltaStelle";

type Miniatura = { url: string; width: number; height: number };

/** Quello che si recensisce: un prodotto, o tutte le stampe dell'ordine insieme. */
export type VoceModulo = {
  /** «p12» o «c-stampe»: il nome dei campi. */
  chiave: string;
  titolo: string;
  /** Per una categoria: i prodotti suoi che c'erano nell'ordine, per nome. */
  dentro: string[];
  insieme: boolean;
  miniature: Miniatura[];
};

/**
 * Il modulo delle recensioni di un ordine: il nome con cui firmare, una
 * volta sola, e per ogni voce le stelle, due righe e, se si vuole, una foto.
 * Le stampe sono una voce sola, comunque siano tante. Si può recensire solo
 * una parte dell'ordine: una voce lasciata vuota si salta, e non torna,
 * perché il link vale per un invio solo.
 *
 * Si invia da `onSubmit` e non con `action`: con `action` React svuota il
 * modulo dopo ogni invio, anche quando torna un errore, e chi ha dato le
 * stelle a tre prodotti e ha dimenticato il nome non deve ridarle. Le foto
 * non stanno nel modulo come file scelti: ognuna arriva già rimpicciolita
 * da `CampoFoto`, e si aggiunge ai dati al momento di mandarli.
 */
export default function ModuloRecensioni({
  chiave,
  nome,
  voci,
  max,
}: {
  chiave: string;
  nome: string | null;
  voci: VoceModulo[];
  max: { testo: number; autore: number };
}) {
  const [esito, azione, inCorso] = useActionState<EsitoRecensione, FormData>(inviaRecensioni, {});
  const [autore, setAutore] = useState(nome ?? "");
  const [preparo, setPreparo] = useState(0);
  const [conFoto, setConFoto] = useState(false);
  const foto = useRef(new Map<string, File>());
  const base = useId();
  const campi = esito.campi ?? {};

  const suFoto = useCallback((voce: string, file: File | null) => {
    if (file) foto.current.set(voce, file);
    else foto.current.delete(voce);
  }, []);
  const suPreparo = useCallback((si: boolean) => setPreparo((n) => n + (si ? 1 : -1)), []);

  /*
    Di solito non si vede: l'azione rifà la pagina, che col link ormai
    usato mostra il grazie con le recensioni. Resta per il caso in cui la
    pagina non si rifaccia, perché il modulo non rimanga lì come se l'invio
    non fosse andato.
  */
  if (esito.fatto) {
    return (
      <div role="status" className="border-t border-line pt-10">
        <p className="display-statement font-display text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.15]">
          Grazie! Le tue parole sono già nello Shop.
        </p>
        <p className="prose-measure mt-5 text-lg leading-relaxed text-ink-soft">
          Mi aiuta tantissimo sapere com’è arrivato e dove l’hai messo.
        </p>
      </div>
    );
  }

  const occupato = inCorso || preparo > 0;

  return (
    <form
      noValidate
      className="space-y-14"
      onSubmit={(e) => {
        e.preventDefault();
        if (occupato) return;
        const dati = new FormData(e.currentTarget);
        for (const [voce, file] of foto.current) dati.set(`foto-${voce}`, file, file.name);
        setConFoto(foto.current.size > 0);
        startTransition(() => azione(dati));
      }}
    >
      <input type="hidden" name="chiave" value={chiave} />

      <ul className="space-y-14">
        {voci.map((v) => (
          <Voce
            key={v.chiave}
            voce={v}
            errore={campi[v.chiave]}
            erroreFoto={campi[`foto-${v.chiave}`]}
            max={max.testo}
            suFoto={suFoto}
            suPreparo={suPreparo}
          />
        ))}
      </ul>

      <div className="group/campo max-w-md">
        <label htmlFor={`${base}-autore`} className={`${LABEL} group-has-[:focus]/campo:text-ink`}>
          Firma
        </label>
        <input
          id={`${base}-autore`}
          name="autore"
          value={autore}
          onChange={(e) => setAutore(e.target.value)}
          maxLength={max.autore}
          autoComplete="given-name"
          aria-invalid={Boolean(campi.autore)}
          aria-describedby={`${base}-autore-nota`}
          className={`${CONTROL} mt-2`}
        />
        <p id={`${base}-autore-nota`} className={`mt-2 text-xs ${campi.autore ? "text-accent" : "text-ink-faint"}`}>
          {campi.autore ?? "Esce così sotto la recensione. Basta il nome."}
        </p>
      </div>

      <div>
        {esito.errore && (
          <p role="alert" className="nota mb-6 max-w-md text-sm">
            {esito.errore}
          </p>
        )}
        <button
          type="submit"
          disabled={occupato}
          className="cursor-pointer rounded-md bg-ink px-6 py-3 text-sm text-paper transition-opacity hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-ink disabled:cursor-wait disabled:opacity-60"
        >
          {inCorso
            ? conFoto
              ? "Carico la foto…"
              : "Invio…"
            : preparo > 0
              ? "Preparo la foto…"
              : voci.length > 1
                ? "Pubblica le recensioni"
                : "Pubblica la recensione"}
        </button>
      </div>
    </form>
  );
}

/** «Il faro, Gatto e Mare» */
const elenco = (nomi: string[]) =>
  nomi.length < 2 ? (nomi[0] ?? "") : `${nomi.slice(0, -1).join(", ")} e ${nomi[nomi.length - 1]}`;

function Voce({
  voce: v,
  errore,
  erroreFoto,
  max,
  suFoto,
  suPreparo,
}: {
  voce: VoceModulo;
  errore?: string;
  erroreFoto?: string;
  max: number;
  suFoto: (voce: string, file: File | null) => void;
  suPreparo: (si: boolean) => void;
}) {
  const [voto, setVoto] = useState(0);
  const [testo, setTesto] = useState("");
  const base = useId();
  const miniature = v.miniature.slice(0, 3);

  return (
    <li className={miniature.length > 0 ? "grid gap-6 sm:grid-cols-[7rem_1fr] sm:gap-8" : undefined}>
      <input type="hidden" name="voce" value={v.chiave} />
      {miniature.length > 0 && <Mazzo miniature={miniature} />}

      <div className="min-w-0">
        <p className="display-title font-display">{v.titolo}</p>
        {v.insieme && (
          <p className="prose-measure mt-1.5 text-sm leading-relaxed text-ink-soft">
            {v.dentro.length > 1
              ? `${elenco(v.dentro)}: una recensione per tutte.`
              : v.dentro.length === 1
                ? v.dentro[0]
                : "Una recensione per tutte quelle che hai preso."}
          </p>
        )}

        <div className="mt-4">
          <SceltaStelle
            name={`voto-${v.chiave}`}
            legenda={`Quante stelle a ${v.insieme ? v.titolo.toLowerCase() : v.titolo}`}
            voto={voto}
            onVoto={setVoto}
            descritta={errore ? `${base}-errore` : undefined}
          />
        </div>

        <div className="group/campo mt-5">
          <label htmlFor={`${base}-testo`} className={`${LABEL} group-has-[:focus]/campo:text-ink`}>
            Com’è
          </label>
          <textarea
            id={`${base}-testo`}
            name={`testo-${v.chiave}`}
            rows={3}
            maxLength={max}
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            placeholder={
              v.insieme
                ? "Com’è arrivato il pacco, la carta, i colori, dove le hai appese…"
                : "Com’è arrivato, la carta, i colori, dove l’hai messo…"
            }
            aria-invalid={Boolean(errore)}
            className={`${CONTROL} mt-2 field-sizing-content resize-y leading-relaxed`}
          />
          <div className="mt-2 flex justify-between gap-4 text-xs">
            <span id={`${base}-errore`} className="text-accent">
              {errore}
            </span>
            <span className="figures text-ink-faint">
              {testo.length}/{max}
            </span>
          </div>
        </div>

        <CampoFoto
          className="mt-8"
          nota={
            v.insieme
              ? "Dove le hai appese, in che cornice: chi guarda le stampe la vede accanto alle tue parole."
              : "Dove l’hai messo, come lo usi: chi guarda lo Shop la vede accanto alle tue parole."
          }
          errore={erroreFoto}
          onFile={(f) => suFoto(v.chiave, f)}
          onPreparo={suPreparo}
        />
      </div>
    </li>
  );
}

/**
 * Le miniature di quello che si recensisce. Una stampa sola sta da sola; di
 * più, si sovrappongono un poco, sfalsate come fogli lasciati uno sull'altro
 * sul tavolo, e se ne vedono al più tre.
 */
function Mazzo({ miniature }: { miniature: Miniatura[] }) {
  if (miniature.length === 1) {
    const m = miniature[0];
    return (
      <div className="w-24 sm:w-28">
        <Image
          src={m.url}
          alt=""
          width={m.width}
          height={m.height}
          sizes="112px"
          className="aspect-[4/5] w-full bg-paper-deep object-cover"
        />
      </div>
    );
  }
  // Ogni foglio scende e si sposta di tanto sotto il precedente.
  const passo = 0.75; // rem
  const n = miniature.length;
  const largo = `calc(100% - ${(n - 1) * passo}rem)`;
  return (
    <div className="relative w-24 sm:w-28" style={{ paddingBottom: `${(n - 1) * passo}rem` }}>
      {miniature.map((m, i) => (
        <Image
          key={m.url}
          src={m.url}
          alt=""
          width={m.width}
          height={m.height}
          sizes="112px"
          className={`aspect-[4/5] bg-paper-deep object-cover outline-2 outline-paper ${i === 0 ? "relative" : "absolute"}`}
          style={{ width: largo, ...(i > 0 && { top: `${i * passo}rem`, left: `${i * passo}rem`, zIndex: i }) }}
        />
      ))}
    </div>
  );
}
