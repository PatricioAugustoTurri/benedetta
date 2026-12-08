import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@/components/Icon";
import { prezzo } from "@/data/shop";
import { site } from "@/data/site";
import { richiediAccesso } from "@/lib/auth";
import { conArticolo } from "@/lib/oggi";
import { getOrdine, type Ordine } from "@/lib/prodotti";
import { indirizzoNegozio, nomePaese } from "@/lib/spedizione";
import StampaOrdine from "../../../components/StampaOrdine";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ subito?: string }>;
};

const numero = (id: string) => {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/*
  Il titolo è anche il nome del file quando si stampa in PDF, e l'intestazione
  che il browser mette in cima al foglio: «Ordine #12 · Maria Rossi» si
  ritrova in una cartella, «Ordini · Illustrando» no.
*/
export async function generateMetadata({ params }: Props) {
  const n = numero((await params).id);
  const o = n ? await getOrdine(n) : null;
  return { title: { absolute: o ? `Ordine #${o.id}${o.nome ? ` · ${o.nome}` : ""}` : "Ordine" } };
}

const giornoEOra = (d: Date) =>
  new Intl.DateTimeFormat("it-IT", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Rome" }).format(d);

const giorno = (d: Date) =>
  new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Rome" }).format(d);

const ilGiorno = (d: Date) => conArticolo("il", giorno(d));
const dalGiorno = (d: Date) => conArticolo("dal", giorno(d));

/**
 * La distinta di un ordine, da stampare: tutto quello che porta la mail
 * «Nuovo ordine» —cosa, quante copie, a quanto, a chi e dove— su un foglio A4,
 * da tenere nel raccoglitore o da mettere accanto al pacco mentre lo prepara.
 *
 * A schermo è il foglio appoggiato sul tavolo, con il ritorno agli ordini e il
 * pulsante sopra; in stampa resta solo il foglio. Aperta dal «Stampa»
 * dell'ordine (`?subito`), la finestra di stampa parte da sola.
 */
export default async function StampaOrdinePage({ params, searchParams }: Props) {
  await richiediAccesso("/admin/ordini");
  const n = numero((await params).id);
  if (!n) notFound();
  const o = await getOrdine(n);
  if (!o) notFound();
  const { subito } = await searchParams;

  const ritiro = o.consegna === "ritiro";
  const copie = o.righe.reduce((s, r) => s + r.quantita, 0);

  return (
    <div className="min-h-full bg-paper-deep py-8 md:py-12 print:bg-transparent print:p-0">
      {/* @page non si può limitare a una pagina: vive qui perché solo questa si stampa apposta. */}
      <style>{`@page { size: A4; margin: 14mm 16mm 16mm; }`}</style>

      <div className="mx-auto w-full max-w-[210mm] px-4 sm:px-6 print:max-w-none print:px-0">
        <div className="mb-6 flex items-center justify-between gap-4 print:hidden">
          <Link
            href={`/admin/ordini#ord-${o.id}`}
            className="group inline-flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink"
          >
            <ArrowLeft
              size={16}
              className="shrink-0 transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:-translate-x-0.5"
            />
            <span className="link-underline">Agli ordini</span>
          </Link>
          <StampaOrdine subito={subito !== undefined} />
        </div>

        <article className="bg-paper px-6 py-8 text-ink shadow-[0_1px_2px_rgba(28,26,22,0.06),0_18px_40px_-18px_rgba(28,26,22,0.22)] sm:px-[14mm] sm:py-[14mm] print:bg-transparent print:p-0 print:shadow-none">
          <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6 border-b border-ink pb-6">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element -- un PNG piccolo, servito così com'è anche in stampa */}
              <img src="/benedetta-zibetti-wordmark.png" alt={site.name} width={132} className="block h-auto w-[132px]" />
              <h1 className="mt-6 text-[1.75rem] leading-[1.1] font-medium tracking-[-0.025em]">
                Ordine <span className="figures">#{o.id}</span>
              </h1>
              <p className="mt-2 text-sm text-ink-soft">Pagato {giornoEOra(o.creato)}</p>
            </div>
            <div className="sm:text-right">
              <p className="figures text-[1.75rem] leading-[1.1] font-medium tracking-[-0.025em]">{prezzo(o.totale)}</p>
              <p className="mt-2 text-sm text-ink-soft">
                {copie === 1 ? "1 copia" : `${copie} copie`} · {ritiro ? "ritiro in negozio" : "spedizione"}
              </p>
            </div>
          </header>

          <table className="mt-8 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="label w-[3.5rem] pb-2 font-normal">Q.tà</th>
                <th scope="col" className="label pb-2 font-normal">Articolo</th>
                <th scope="col" className="label w-[5.5rem] pb-2 text-right font-normal">Prezzo</th>
                <th scope="col" className="label w-[5.5rem] pb-2 text-right font-normal">Importo</th>
              </tr>
            </thead>
            <tbody>
              {o.righe.map((r, i) => (
                <tr key={i} className="border-b border-line align-baseline break-inside-avoid">
                  <td className="figures py-3 pr-3">{r.quantita}</td>
                  <td className="py-3 pr-3">
                    <span className="block">{r.title}</span>
                    <span className="mt-0.5 block text-ink-soft">
                      {r.formato}
                      {r.colore && ` · Copertina: ${r.colore.toLowerCase()}`}
                    </span>
                  </td>
                  <td className="figures py-3 pl-3 text-right text-ink-soft">{prezzo(r.prezzo)}</td>
                  <td className="figures py-3 pl-3 text-right">{prezzo(r.prezzo * r.quantita)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="figures break-inside-avoid">
              <Conto voce="Subtotale" importo={prezzo(o.subtotale)} primo />
              {o.sconto > 0 && <Conto voce={`Sconto${o.codice ? ` · ${o.codice}` : ""}`} importo={`−${prezzo(o.sconto)}`} />}
              <Conto voce={ritiro ? "Ritiro in negozio" : "Spedizione"} importo={ritiro ? "Gratis" : prezzo(o.spedizione)} ultimo />
              <tr className="border-t border-ink">
                <th scope="row" colSpan={3} className="pt-3 text-left text-[0.9375rem] font-medium">Totale</th>
                <td className="pt-3 text-right text-[0.9375rem] font-medium">{prezzo(o.totale)}</td>
              </tr>
            </tfoot>
          </table>

          <div className="mt-12 grid gap-x-10 gap-y-8 border-t border-line pt-8 text-sm leading-relaxed sm:grid-cols-3 print:grid-cols-3 break-inside-avoid">
            <section>
              <h2 className={`label mb-2 ${ritiro ? "text-accent" : ""}`}>{ritiro ? "Ritiro in negozio" : "Spedizione a"}</h2>
              <address className="not-italic">
                {destinazione(o).map((r, i) => (
                  <span key={i} className="block">
                    {r}
                  </span>
                ))}
              </address>
              {ritiro && <p className="mt-2 text-ink-soft">Passa a prenderlo in {indirizzoNegozio()}.</p>}
            </section>

            <section>
              <h2 className="label mb-2">Contatti</h2>
              <p className="break-all">{o.email}</p>
              {o.telefono && <p className="figures">{o.telefono}</p>}
              {o.codiceFiscale && (
                <p className="text-ink-soft">
                  CF <span className="figures tracking-[0.04em] text-ink">{o.codiceFiscale}</span>
                </p>
              )}
            </section>

            <section>
              <h2 className="label mb-2">Stato</h2>
              <p>{stato(o)}</p>
              {o.tracking && <p className="figures break-all text-ink-soft">{o.tracking}</p>}
              <p className="mt-2 text-ink-soft">
                SumUp <span className="figures break-all">{o.transazione ?? o.pagamento}</span>
              </p>
            </section>
          </div>

          <footer className="figures mt-14 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-line pt-4 text-xs text-ink-faint">
            <span>
              {site.name} · {site.url.replace(/^https?:\/\//, "")}
            </span>
            <span>Stampato {ilGiorno(new Date())}</span>
          </footer>
        </article>
      </div>
    </div>
  );
}

function Conto({ voce, importo, primo, ultimo }: { voce: string; importo: string; primo?: boolean; ultimo?: boolean }) {
  const aria = `${primo ? "pt-4" : "pt-1"} ${ultimo ? "pb-3" : "pb-1"}`;
  return (
    <tr className="text-ink-soft">
      <th scope="row" colSpan={3} className={`text-left font-normal ${aria}`}>
        {voce}
      </th>
      <td className={`text-right ${aria}`}>{importo}</td>
    </tr>
  );
}

/** Per una spedizione l'indirizzo, riga per riga; per un ritiro, chi passa. */
function destinazione(o: Ordine): string[] {
  if (o.consegna === "ritiro") return [o.nome ?? o.email];
  const a = o.indirizzo;
  return [
    o.nome ?? "",
    a.line1 ?? "",
    a.line2 ?? "",
    [a.postal_code, a.city, a.state].filter(Boolean).join(" "),
    a.country ? nomePaese(a.country) : "",
  ].filter((r) => r.trim().length > 0);
}

/** A che punto è, detto come lo dice la pagina degli ordini. */
function stato(o: Ordine): string {
  const ritiro = o.consegna === "ritiro";
  if (o.stato === "rimborsato") return `Rimborsato${o.rimborsato ? ` ${ilGiorno(o.rimborsato)}` : ""}`;
  if (o.stato === "spedito")
    return ritiro
      ? `Ritirato${o.spedito ? ` ${ilGiorno(o.spedito)}` : ""}`
      : `Spedito${o.spedito ? ` ${ilGiorno(o.spedito)}` : ""}${o.corriere ? ` con ${o.corriere}` : ""}`;
  if (ritiro) return o.pronto ? `Pronto ${dalGiorno(o.pronto)}` : "Da preparare per il ritiro";
  return "Da spedire";
}
