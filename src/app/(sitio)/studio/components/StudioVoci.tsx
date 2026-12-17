import Link from "next/link";
import FotoRecensione from "@/components/FotoRecensione";
import Reveal from "@/components/Reveal";
import Stelle from "@/components/Stelle";
import { MISURA_IN_GRANDE, vociPerAbout, type Voce } from "@/lib/voci";

/** Quante se ne vedono prima di «Leggi le altre». */
const SUBITO = 6;

/**
 * «Dicono di me»: le parole di chi ha comprato una stampa o commissionato un
 * ritratto, in fondo ad About (cliente, 2026-12-17). Vengono dopo «Come
 * lavoro» e prima della chiusura: chi legge la bio, poi come lavora, poi
 * cosa ne dicono gli altri, arriva a «Hai un progetto in mente?» con la
 * risposta già in mano.
 *
 * Una sta in grande —la sceglie lei dall'admin, o la più recente che si
 * regge da sola (`vociPerAbout`)— con le virgolette in terracotta, che sono
 * un segno e non un fondo. Un gradino sotto la chiusura e non alla sua
 * misura: due frasi grandi una sotto l'altra si contenderebbero la pagina.
 * Se lei ne sceglie una lunga, scende ancora di un gradino.
 *
 * Le altre hanno la forma delle testimonianze dei servizi —virgolette
 * pallide, citazione, foto, firma— a due colonne. Ognuna dice di cosa parla
 * e ci porta: le parole di qualcuno su un ritratto sono anche la strada per
 * vederne altri. Le prime sei subito; le altre dietro un `<details>`, senza
 * JavaScript.
 *
 * Nessuna media di stelle: le testimonianze copiate a mano non ne hanno, e
 * una media di metà delle voci direbbe una cosa falsa. Senza voci la sezione
 * non c'è.
 */
export default async function StudioVoci() {
  const { evidenza, altre } = await vociPerAbout();
  if (!evidenza && altre.length === 0) return null;

  const subito = altre.slice(0, SUBITO);
  const dopo = altre.slice(SUBITO);

  return (
    <section className="shell mt-24 md:mt-32" aria-labelledby="dicono">
      <Reveal>
        <h2 id="dicono" className="label border-b border-line pb-4">
          Dicono di me
        </h2>
      </Reveal>

      {evidenza && <VoceInGrande voce={evidenza} />}

      {subito.length > 0 && (
        <div className={evidenza ? "mt-16 border-t border-line pt-12 md:mt-20 md:pt-14" : "mt-10"}>
          <ListaVoci voci={subito} />

          {dopo.length > 0 && (
            <details className="group mt-12 open:mt-0">
              {/*
                Si apre e basta: la lista continua sotto le prime sei come se ci
                fosse sempre stata. Un «Mostrane meno» resterebbe a metà della
                lista, a fare da divisorio fra voci che non sono divise.
              */}
              <summary className="inline-flex cursor-pointer list-none items-center gap-2 text-sm text-ink-soft transition-colors group-open:hidden hover:text-ink [&::-webkit-details-marker]:hidden">
                <span className="link-underline">
                  {dopo.length === 1 ? "Leggi l’altra" : `Leggi le altre ${dopo.length}`}
                </span>
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3 shrink-0 text-ink-faint">
                  <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.25" fill="none" strokeLinecap="round" />
                </svg>
              </summary>
              <div className="mt-12">
                <ListaVoci voci={dopo} />
              </div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function VoceInGrande({ voce: v }: { voce: Voce }) {
  const lunga = v.testo.length > MISURA_IN_GRANDE;
  return (
    <Reveal>
      <figure className="mt-10 grid gap-8 md:mt-14 md:grid-cols-12 md:gap-16">
        <div className={v.foto ? "md:col-span-8" : "md:col-span-10"}>
          <span aria-hidden="true" className="display-h1 block text-6xl leading-none text-accent md:text-7xl">
            “
          </span>
          <blockquote
            className={`display-section -mt-3 text-pretty whitespace-pre-line text-ink md:-mt-4 ${
              lunga
                ? "max-w-[52ch] text-xl leading-normal md:text-[1.375rem]"
                : "max-w-[38ch] text-[clamp(1.375rem,2.5vw,1.875rem)] leading-[1.3]"
            }`}
          >
            {v.testo}
          </blockquote>
          <figcaption className="mt-7">
            <Firma voce={v} />
          </figcaption>
        </div>
        {v.foto && (
          <div className="md:col-span-4 md:self-end">
            <FotoRecensione foto={v.foto} autore={v.autore} inEvidenza />
          </div>
        )}
      </figure>
    </Reveal>
  );
}

function ListaVoci({ voci }: { voci: Voce[] }) {
  return (
    <ul className="grid gap-x-14 gap-y-12 md:grid-cols-2">
      {voci.map((v, i) => (
        <li key={v.chiave}>
          <Reveal delay={(i % 2) * 90}>
            <figure>
              <span aria-hidden="true" className="display-h1 block text-5xl leading-none text-ink-faint/50">
                “
              </span>
              <blockquote className="prose-measure -mt-2 text-lg leading-relaxed text-pretty whitespace-pre-line text-ink">
                {v.testo}
              </blockquote>
              {v.foto && <FotoRecensione foto={v.foto} autore={v.autore} className="mt-5" />}
              <figcaption className="mt-4">
                <Firma voce={v} />
              </figcaption>
            </figure>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

/** Le stelle se le ha date, chi è, e di cosa parla, con la strada per vederlo. */
function Firma({ voce: v }: { voce: Voce }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
      {v.voto != null && <Stelle voto={v.voto} className="text-xs" />}
      <span>
        {v.autore}
        {v.dettaglio && <span className="text-ink-faint"> · {v.dettaglio}</span>}
        {v.di && (
          <span className="text-ink-faint">
            {" · "}
            {v.di.href ? (
              <Link href={v.di.href} className="link-underline transition-colors hover:text-ink">
                {v.di.title}
              </Link>
            ) : (
              v.di.title
            )}
          </span>
        )}
      </span>
    </span>
  );
}
