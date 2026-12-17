import type { ReactNode } from "react";
import { prezzo, variante } from "@/data/shop";
import { site } from "@/data/site";
import { Stampante } from "@/components/Icon";
import Image from "@/components/Immagine";
import Stelle from "@/components/Stelle";
import { correoConfigurado } from "@/lib/correo";
import { statoMigrazioneRecensioni } from "@/lib/migrazioni";
import { richiediAccesso } from "@/lib/auth";
import { bigliettiPerOrdine, type Codice } from "@/lib/codici";
import { conArticolo, oggiInItalia } from "@/lib/oggi";
import { listOrdini, ultimoCorriere, type Ordine } from "@/lib/prodotti";
import {
  linkRecensione,
  listRecensioni,
  nomeProprio,
  ordiniDaChiedere,
  statoRecensioniOrdini,
  type StatoRecensioneOrdine,
} from "@/lib/recensioni";
import { indirizzoNegozio, nomePaese } from "@/lib/spedizione";
import { sumupConfigurato, sumupInProva } from "@/lib/sumup";
import { chiaveInEvidenza } from "@/lib/voci";
import { pingDb } from "@/lib/works";
import BigliettoOrdine from "../components/BigliettoOrdine";
import InEvidenza from "../components/InEvidenza";
import RimborsaOrdine from "../components/RimborsaOrdine";
import AttivaRecensioni from "../components/AttivaRecensioni";
import ChiediATutti from "../components/ChiediATutti";
import RecensioneOrdine from "../components/RecensioneOrdine";
import RitiroOrdine from "../components/RitiroOrdine";
import Sezione from "../components/Sezione";
import SpedisciOrdine from "../components/SpedisciOrdine";
import { cancellaRecensioneAzione, riavvisaAzione, rimettiDaSpedireAzione, togliFotoRecensioneAzione } from "./actions";

export const metadata = { title: "Ordini" };

const data = (d: Date) =>
  new Intl.DateTimeFormat("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(d);

/**
 * Gli ordini pagati, dal più recente. Ognuno porta tutto quello che serve
 * per spedirlo —cosa, quante copie, a chi, dove— senza aprire SumUp, e due
 * gesti: segnarlo come spedito e, se qualcuno ci ripensa, rimborsarlo.
 * Tutti e due chiedono un secondo sì prima di partire.
 *
 * Quelli da spedire vanno sopra e con il punto terracotta, perché sono
 * quelli che chiedono qualcosa; subito sotto quelli da ritirare in negozio,
 * che non si imballano ma aspettano qualcuno; gli spediti e i ritirati
 * scendono e si spengono, e i rimborsati vanno in fondo, fuori dai conti di
 * tutti i giorni.
 */
export default async function OrdiniPage() {
  await richiediAccesso("/admin/ordini");
  if (!(await pingDb())) {
    return (
      <section className="shell py-24">
        <h1 className="display-lead font-display text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.15]">
          Il database non risponde.
        </h1>
      </section>
    );
  }

  const [ordini, corriere, biglietti, recensioni, statoRecensioni] = await Promise.all([
    listOrdini(),
    ultimoCorriere(),
    bigliettiPerOrdine(),
    listRecensioni(),
    statoRecensioniOrdini(),
  ]);
  const [migrazione, daChiedere, inEvidenza] = await Promise.all([
    statoMigrazioneRecensioni(),
    ordiniDaChiedere(),
    chiaveInEvidenza(),
  ]);
  const oggi = oggiInItalia();
  const daSpedire = ordini.filter((o) => o.stato === "pagato" && o.consegna === "spedizione");
  const daRitirare = ordini.filter((o) => o.stato === "pagato" && o.consegna === "ritiro");
  const spediti = ordini.filter((o) => o.stato === "spedito");
  const qualcheRitiro = spediti.some((o) => o.consegna === "ritiro");
  const rimborsati = ordini.filter((o) => o.stato === "rimborsato");
  const sumupAttivo = sumupConfigurato();

  const statoSumup = !sumupAttivo ? "spento" : sumupInProva() ? "prova" : "attivo";
  const gruppo = { corriere: null, biglietti, oggi, sumupAttivo, statoRecensioni, correoAttivo: correoConfigurado() };

  return (
    <section className="shell pt-8 pb-24 md:pt-12">
      {/* Le sezioni parlano da sole; il titolo serve a chi naviga con un
          lettore di schermo, per sapere in che pagina è. */}
      <h1 className="sr-only">Ordini</h1>
      {/*
        Prima stava solo nella colonna di destra, che era in alto. Con le
        sezioni il pagamento scende in fondo, e un SumUp spento o in prova è
        di quelle cose da sapere prima di guardare un ordine, non dopo.
      */}
      {statoSumup !== "attivo" && (
        <p className={`mb-8 nota ${statoSumup === "prova" ? "nota--neutra" : ""}`}>
          {statoSumup === "spento"
            ? "SumUp non è ancora collegato: il carrello funziona, ma il pagamento non parte."
            : "SumUp è in modalità di prova: gli ordini sono finti e non si muove denaro."}
        </p>
      )}

      <div className="space-y-20 md:space-y-28">
        <Gruppo
          id="ord-da-spedire"
          titolo="Da spedire"
          ordini={daSpedire}
          vuoto={
            ordini.length === 0
              ? "Non è ancora arrivato nessun ordine. Quando qualcuno paga una stampa, compare qui e ti arriva una mail."
              : daRitirare.length > 0
                ? "Niente da spedire: c'è solo da preparare quelli da ritirare, qui sotto."
                : "Niente da spedire."
          }
          testo={
            <>
              <p>Ogni ordine porta cosa, quante copie, a chi e dove, senza aprire SumUp.</p>
              <p>
                Il corriere è obbligatorio, il numero per seguirlo no. Prima di segnarlo come
                spedito ti rilegge tutto e aspetta un secondo sì.
              </p>
            </>
          }
          {...gruppo}
          corriere={corriere}
        />
        {daRitirare.length > 0 && (
          <Gruppo
            id="ord-da-ritirare"
            titolo="Da ritirare in negozio"
            ordini={daRitirare}
            testo={
              <>
                <p>Chi ha comprato passa a prenderlo in {indirizzoNegozio()}. Ha già pagato, e la spedizione no.</p>
                <p>
                  Quando è stampato lo segni pronto, e gli arriva una mail con l&apos;indirizzo. Quando
                  passa, lo segni ritirato.
                </p>
              </>
            }
            {...gruppo}
          />
        )}
        {spediti.length > 0 && (
          <Gruppo
            id="ord-spediti"
            titolo={qualcheRitiro ? "Spediti e ritirati" : "Spediti"}
            ordini={spediti}
            testo={<p>Se uno è segnato per sbaglio, torna fra quelli da fare.</p>}
            {...gruppo}
          />
        )}
        {rimborsati.length > 0 && (
          <Gruppo
            id="ord-rimborsati"
            titolo="Rimborsati"
            ordini={rimborsati}
            testo={<p>Restano qui per i conti, fuori da quelli di tutti i giorni.</p>}
            {...gruppo}
          />
        )}

        <Sezione
          id="ord-recensioni"
          titolo="Recensioni"
          azione={migrazione.pronte && correoConfigurado() ? <ChiediATutti persone={daChiedere.length} /> : undefined}
          accanto={recensioni.length === 1 ? "1 recensione" : `${recensioni.length} recensioni`}
          testo={
            <>
              <p>
                Le lasciano i clienti dal link del loro ordine, senza account, ed escono subito nella
                pagina del prodotto. Le stampe ne hanno una sola per ordine, che esce in ogni stampa,
                con la foto se l&apos;hanno mandata.
              </p>
              <p>
                Il link parte con la mail di spedizione. Quando pensi che il pacco sia arrivato, o
                dopo un ritiro, puoi chiederla dall&apos;ordine.
              </p>
              <p>Se ne cancelli una, chi l&apos;ha scritta può lasciarne un&apos;altra dallo stesso link.</p>
              <p>
                Escono anche in fondo ad About, con le testimonianze dei servizi. Una sta in grande:
                la scegli tu, qui o in un servizio. Se non ne scegli nessuna, sale la più recente da
                cinque stelle.
              </p>
            </>
          }
        >
          {!migrazione.pronte ? (
            <AttivaRecensioni errore={migrazione.errore} />
          ) : recensioni.length === 0 ? (
            <p className="prose-measure text-sm text-ink-faint">Non è ancora arrivata nessuna recensione.</p>
          ) : (
            <ul className="border-t border-line lg:-mt-6 lg:border-t-0">
              {recensioni.map((r) => (
                <li key={r.id} className="flex gap-4 border-b border-line py-5">
                  {r.foto && (
                    <a
                      href={r.foto.url}
                      target="_blank"
                      rel="noopener"
                      className="shrink-0 self-start"
                      title="Apri la foto"
                    >
                      <Image
                        src={r.foto.url}
                        alt={`La foto di ${r.autore}`}
                        width={r.foto.width}
                        height={r.foto.height}
                        sizes="80px"
                        className="h-auto max-h-20 w-auto max-w-20 bg-paper-deep"
                      />
                    </a>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <Stelle voto={r.voto} />
                      <span>{r.titolo}</span>
                    </p>
                    <p className="prose-measure mt-2 text-sm leading-relaxed whitespace-pre-line text-ink">{r.testo}</p>
                    <p className="figures mt-1.5 text-xs text-ink-faint">
                      {r.autore} · {r.ordine === null ? "comprato fuori dal sito" : `ordine #${r.ordine}`} · {data(r.creata)}
                    </p>
                    <div className="mt-2">
                      <InEvidenza tipo="recensione" id={r.id} autore={r.autore} attiva={inEvidenza === `r${r.id}`} />
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <form action={cancellaRecensioneAzione}>
                      <input type="hidden" name="id" value={r.id} />
                      <button
                        type="submit"
                        className="link-underline text-xs text-ink-faint transition-colors hover:text-accent"
                      >
                        Cancella<span className="sr-only"> la recensione di {r.autore}</span>
                      </button>
                    </form>
                    {r.foto && (
                      <form action={togliFotoRecensioneAzione}>
                        <input type="hidden" name="id" value={r.id} />
                        <button
                          type="submit"
                          className="link-underline text-xs text-ink-faint transition-colors hover:text-accent"
                        >
                          Togli la foto<span className="sr-only"> di {r.autore}</span>
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Sezione>

        <Sezione
          id="ord-pagamenti"
          titolo="Pagamenti"
          accanto={statoSumup === "spento" ? "SumUp non collegato" : statoSumup === "prova" ? "SumUp in prova" : "SumUp attivo"}
          testo={
            <p>
              {statoSumup === "spento"
                ? "Senza SumUp il carrello funziona, ma il pagamento non parte."
                : statoSumup === "prova"
                  ? "In prova gli ordini sono finti e non si muove denaro, nemmeno con un rimborso."
                  : "Un rimborso intero parte da qui, dall'ordine; uno a metà si fa dall'app di SumUp, dove ogni ordine si ritrova con il suo codice di transazione."}
            </p>
          }
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-y border-line py-4 lg:-mt-4 lg:border-t-0">
            <p className="text-sm text-ink-soft">
              Tutti gli ordini in un foglio di calcolo, da mandare a chi tiene i conti.
            </p>
            <a
              href="/admin/ordini/esporta"
              download
              className="link-underline text-sm text-ink transition-colors hover:text-accent"
            >
              Scarica gli ordini (CSV)
            </a>
          </div>
        </Sezione>
      </div>
    </section>
  );
}

function Gruppo({
  id,
  titolo,
  ordini,
  vuoto,
  testo,
  corriere,
  biglietti,
  oggi,
  sumupAttivo,
  statoRecensioni,
  correoAttivo,
}: {
  id: string;
  titolo: string;
  ordini: Ordine[];
  vuoto?: string;
  testo: ReactNode;
  corriere: string | null;
  biglietti: Map<number, Codice>;
  oggi: string;
  sumupAttivo: boolean;
  statoRecensioni: Map<number, StatoRecensioneOrdine>;
  correoAttivo: boolean;
}) {
  return (
    <Sezione
      id={id}
      titolo={titolo}
      accanto={ordini.length === 1 ? "1 ordine" : `${ordini.length} ordini`}
      testo={testo}
    >
      {ordini.length === 0 ? (
        <p className="prose-measure text-sm text-ink-faint">{vuoto}</p>
      ) : (
        <ul className="border-t border-line lg:-mt-6 lg:border-t-0">
          {ordini.map((o) => (
            <Voce
              key={o.id}
              ordine={o}
              corriere={corriere}
              biglietto={biglietti.get(o.id) ?? null}
              oggi={oggi}
              sumupAttivo={sumupAttivo}
              recensione={statoRecensioni.get(o.id) ?? null}
              correoAttivo={correoAttivo}
            />
          ))}
        </ul>
      )}
    </Sezione>
  );
}

function Voce({
  ordine: o,
  corriere,
  biglietto,
  oggi,
  sumupAttivo,
  recensione,
  correoAttivo,
}: {
  ordine: Ordine;
  corriere: string | null;
  biglietto: Codice | null;
  oggi: string;
  sumupAttivo: boolean;
  /** Null prima della migrazione 020. */
  recensione: StatoRecensioneOrdine | null;
  correoAttivo: boolean;
}) {
  const a = o.indirizzo;
  const ritiro = o.consegna === "ritiro";
  const spedito = o.stato === "spedito";
  const rimborsato = o.stato === "rimborsato";
  const rimborso = (
    <RimborsaOrdine id={o.id} importo={prezzo(o.totale)} email={o.email} sumupAttivo={sumupAttivo} />
  );
  // Il QR per il pacco c'è da subito; il resto quando l'ordine è arrivato.
  const rigaRecensione = !rimborsato && recensione && (
    <RecensioneOrdine
      id={o.id}
      consegnato={spedito}
      nome={nomeProprio(o.nome)}
      link={linkRecensione(site.url, recensione.chiave)}
      chiesta={recensione.chiesta?.toISOString() ?? null}
      usata={recensione.usata}
      lasciate={recensione.lasciate}
      prodotti={new Set(o.righe.map((r) => r.slug)).size}
      correoAttivo={correoAttivo}
    />
  );

  return (
    <li id={`ord-${o.id}`} className={`scroll-mt-16 border-b border-line py-6 ${spedito || rimborsato ? "text-ink-soft" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="flex items-center gap-2 text-[0.9375rem]">
          <span
            aria-hidden="true"
            className={`block h-1 w-1 rounded-full ${spedito || rimborsato ? "bg-ink-faint" : "bg-accent"}`}
          />
          <span className="figures">#{o.id}</span>
          <span className="text-ink-faint">·</span>
          {o.nome ?? o.email}
        </p>
        <p className="figures text-sm">
          <span className={rimborsato ? "line-through decoration-ink-faint" : ""}>{prezzo(o.totale)}</span>
          <span className="ml-3 text-xs text-ink-faint">{data(o.creato)}</span>
          {/* Si apre in un'altra scheda e chiede subito la stampa: la lista resta dov'era. */}
          <a
            href={`/admin/ordini/${o.id}/stampa?subito`}
            target="_blank"
            rel="noopener"
            className="group ml-4 inline-flex items-baseline gap-1 text-xs text-ink-soft transition-colors hover:text-accent"
          >
            <Stampante size={15} className="shrink-0 translate-y-[3px]" />
            <span className="link-underline">
              Stampa<span className="sr-only"> l&apos;ordine #{o.id} (si apre in un&apos;altra scheda)</span>
            </span>
          </a>
        </p>
      </div>

      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <ul className="space-y-1 text-sm">
          {o.righe.map((r, i) => (
            <li key={i} className="flex items-baseline justify-between gap-4">
              <span>
                <span className="figures text-ink-faint">{r.quantita} ×</span> {r.title}{" "}
                <span className="text-ink-faint">— {variante(r)}</span>
              </span>
              <span className="figures shrink-0 text-ink-soft">{prezzo(r.prezzo * r.quantita)}</span>
            </li>
          ))}
          {o.sconto > 0 && (
            <li className="figures flex justify-between gap-4 pt-1 text-xs text-ink-faint">
              <span>Codice {o.codice ?? "sconto"}</span>
              <span>−{prezzo(o.sconto)}</span>
            </li>
          )}
          <li className="figures flex justify-between gap-4 pt-1 text-xs text-ink-faint">
            <span>{ritiro ? "Ritiro in negozio" : "Spedizione"}</span>
            <span>{ritiro ? "Gratis" : prezzo(o.spedizione)}</span>
          </li>
        </ul>

        <address className="text-sm not-italic leading-relaxed">
          {ritiro && <span className="label mb-1.5 block text-accent">Ritiro in negozio</span>}
          {(ritiro
            ? [o.nome]
            : [o.nome, a.line1, a.line2, [a.postal_code, a.city, a.state].filter(Boolean).join(" "), a.country && nomePaese(a.country)]
          )
            .filter((r) => r && r.trim().length > 0)
            .map((r, i) => (
              <span key={i} className="block">
                {r}
              </span>
            ))}
          {/* `link-underline` è inline-block: il blocco lo fa la riga che lo contiene. */}
          <span className="mt-1 block">
            <a href={`mailto:${o.email}`} className="link-underline break-all text-xs text-ink-soft">
              {o.email}
            </a>
          </span>
          {o.telefono && (
            <span className="mt-1 block">
              <a href={`tel:${o.telefono.replace(/[^\d+]/g, "")}`} className="link-underline text-xs text-ink-soft">
                <span className="figures">{o.telefono}</span>
              </a>
            </span>
          )}
          {o.codiceFiscale && (
            <span className="mt-1 block text-xs text-ink-soft">
              CF <span className="figures tracking-[0.04em]">{o.codiceFiscale}</span>
            </span>
          )}
          {o.transazione && (
            <span className="mt-1 block text-xs text-ink-faint">
              SumUp <span className="figures">{o.transazione}</span>
            </span>
          )}
        </address>
      </div>

      {!rimborsato && (
        <BigliettoOrdine
          ordine={o.id}
          biglietto={biglietto}
          spedito={spedito}
          ritiro={ritiro}
          oggi={oggi}
          nome={o.nome}
        />
      )}

      {rimborsato ? (
        <p className="mt-4 text-xs text-ink-faint">
          Rimborsato{o.rimborsato && ` ${conArticolo("il", data(o.rimborsato))}`}
          {ritiro
            ? o.spedito
              ? ` · era stato ritirato ${conArticolo("il", data(o.spedito))}`
              : " · non era ancora stato ritirato"
            : o.spedito
              ? ` · era partito ${conArticolo("il", data(o.spedito))}${o.corriere ? ` con ${o.corriere}` : ""}`
              : " · non era ancora partito"}
        </p>
      ) : spedito && ritiro ? (
        <>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-ink-faint">
            <span>Ritirato in negozio{o.spedito && ` ${conArticolo("il", data(o.spedito))}`}</span>
            <form action={rimettiDaSpedireAzione}>
              <input type="hidden" name="id" value={o.id} />
              <button type="submit" className="link-underline transition-colors hover:text-ink">
                Rimetti fra quelli da ritirare
              </button>
            </form>
          </div>
          {rigaRecensione}
          {rimborso}
        </>
      ) : ritiro ? (
        <>
          {o.pronto && (
            <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-ink-faint">
              <span>Pronto {conArticolo("dal", data(o.pronto))}</span>
              {o.avvisato ? (
                <span>· Cliente avvisato per mail</span>
              ) : (
                <form action={riavvisaAzione} className="flex items-baseline gap-2">
                  <input type="hidden" name="id" value={o.id} />
                  <span className="text-accent">· Cliente non avvisato</span>
                  <button type="submit" className="link-underline text-ink transition-colors hover:text-accent">
                    Avvisalo per mail
                  </button>
                </form>
              )}
            </div>
          )}
          <RitiroOrdine id={o.id} nome={o.nome ?? o.email} email={o.email} pronto={Boolean(o.pronto)} />
          {rigaRecensione}
          {rimborso}
        </>
      ) : spedito ? (
        <>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-ink-faint">
            <span>
              Spedito{o.spedito && ` ${conArticolo("il", data(o.spedito))}`}
              {o.corriere && ` con ${o.corriere}`}
              {o.tracking && (
                <>
                  {" · "}
                  {/^https?:\/\//i.test(o.tracking) ? (
                    <a href={o.tracking} target="_blank" rel="noopener noreferrer" className="link-underline text-ink-soft">
                      tracciamento
                    </a>
                  ) : (
                    <span className="figures text-ink-soft">{o.tracking}</span>
                  )}
                </>
              )}
            </span>
            {o.avvisato ? (
              <span>· Cliente avvisato per mail</span>
            ) : (
              <form action={riavvisaAzione} className="flex items-baseline gap-2">
                <input type="hidden" name="id" value={o.id} />
                <span className="text-accent">· Cliente non avvisato</span>
                <button type="submit" className="link-underline text-ink transition-colors hover:text-accent">
                  Avvisalo per mail
                </button>
              </form>
            )}
            <form action={rimettiDaSpedireAzione}>
              <input type="hidden" name="id" value={o.id} />
              <button type="submit" className="link-underline transition-colors hover:text-ink">
                Rimetti fra quelli da spedire
              </button>
            </form>
          </div>
          {rigaRecensione}
          {rimborso}
        </>
      ) : (
        <>
          <SpedisciOrdine id={o.id} corriere={corriere} email={o.email} />
          {rigaRecensione}
          {rimborso}
        </>
      )}
    </li>
  );
}
