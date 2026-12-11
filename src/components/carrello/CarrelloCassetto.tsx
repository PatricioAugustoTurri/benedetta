"use client";

import Link from "next/link";
import { useEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import Image from "@/components/Immagine";
import { AZIONE } from "@/components/azione";
import { ArrowRight } from "@/components/Icon";
import { applicaMinimo, chiaveVoce, prezzo, prodottoHref, variante } from "@/data/shop";
import { Conto } from "./Conti";
import { togli, totaleCarrello, type VoceCarrello } from "./store";

/**
 * Il carrello di passaggio: si apre dalla borsa della barra, dice cosa c'è
 * dentro e porta al carrello vero. Non è il carrello: lì si cambiano le
 * copie, si riconfermano i prezzi contro la tabella e si va alla cassa. Qui
 * si guarda e, al massimo, si toglie.
 *
 * Lo stesso pannello del menu del telefono —carta su carta, un filetto a
 * sinistra, il velo sfocato sull'archivio— ma più largo, perché porta
 * miniature e cifre e non solo parole.
 *
 * Vive in un portale sul `body` e non dentro l'header: quando la barra
 * prende la sfocatura, `backdrop-filter` fa dell'header il riquadro dei suoi
 * discendenti `fixed`, e il pannello resterebbe chiuso nella barra.
 *
 * Le righe non sono riconfermate col server: sono la fotografia del browser.
 * Basta per guardare; la pagina del carrello rifà i conti appena si apre.
 * Sotto i 30 € del minimo d'ordine le stampe in sconto si mostrano a prezzo
 * pieno, come le mostra il carrello.
 */
export default function CarrelloCassetto({
  open,
  onClose,
  voci: crude,
  ritorno,
}: {
  open: boolean;
  /** `restore` falso quando si chiude navigando: il fuoco è della pagina nuova. */
  onClose: (restore?: boolean) => void;
  voci: VoceCarrello[];
  /** Dove torna il fuoco se, all'apertura, non ce l'aveva nessuno. */
  ritorno: RefObject<HTMLElement | null>;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(true);
  const voci = applicaMinimo(crude);

  const close = (restore = true) => {
    restoreFocus.current = restore;
    onClose(restore);
  };

  // Le stesse regole del menu: modale, il fuoco entra e ci resta, Escape
  // chiude, l'archivio dietro non scorre.
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    // Il fuoco torna a chi l'aveva: la borsa, o «Aggiungi al carrello» se il
    // pannello si è aperto aggiungendo. Safari non dà il fuoco a un link
    // cliccato, e allora si torna alla borsa.
    const attivo = document.activeElement;
    const origine =
      attivo instanceof HTMLElement && attivo !== document.body ? attivo : ritorno.current;
    document.body.style.overflow = "hidden";

    const focusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [],
      ).filter((el) => el.tabIndex >= 0);

    focusables()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        restoreFocus.current = true;
        onClose(true);
        return;
      }
      if (e.key !== "Tab") return;

      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      if (restoreFocus.current) origine?.focus();
      restoreFocus.current = true;
    };
  }, [open, onClose, ritorno]);

  const n = voci.length;

  return createPortal(
    <>
      <div
        data-open={open}
        onClick={() => close()}
        aria-hidden="true"
        className="fixed inset-0 z-50 bg-ink/20 opacity-0 backdrop-blur-[2px] transition-opacity duration-300 ease-[var(--ease-out-soft)] data-[open=false]:pointer-events-none data-[open=true]:opacity-100"
      />

      <div
        ref={panelRef}
        id="carrello-cassetto"
        data-open={open}
        inert={!open}
        role="dialog"
        aria-modal="true"
        aria-labelledby="carrello-cassetto-titolo"
        className="group/carrello fixed inset-y-0 right-0 z-50 flex w-[min(88%,26rem)] translate-x-full flex-col border-l border-line bg-paper transition-transform duration-[440ms] ease-[var(--ease-out-soft)] data-[open=false]:duration-[280ms] data-[open=true]:translate-x-0"
      >
        {/*
          La testa del pannello: il titolo e la croce sulla stessa riga, alla
          stessa altezza della borsa che l'ha aperto. La croce è il disegno
          del menu del telefono, i due filetti incrociati.
        */}
        <div className="flex items-center justify-between gap-4 px-[var(--gutter)] pb-4 pt-5">
          <h2 id="carrello-cassetto-titolo" className="text-lg font-medium leading-tight text-ink">
            Carrello
            {n > 0 && (
              <span className="figures ml-2 text-sm font-normal text-ink-faint">
                {n} {n === 1 ? "prodotto" : "prodotti"}
              </span>
            )}
          </h2>
          <button
            type="button"
            onClick={() => close()}
            className="-mr-2.5 flex h-10 w-10 shrink-0 items-center justify-center"
          >
            <span className="sr-only">Chiudi carrello</span>
            <span aria-hidden="true" className="relative block h-2.5 w-5">
              <span className="absolute left-0 top-1/2 block h-px w-full -translate-y-1/2 rotate-45 bg-ink" />
              <span className="absolute left-0 top-1/2 block h-px w-full -translate-y-1/2 -rotate-45 bg-ink" />
            </span>
          </button>
        </div>

        {n === 0 ? (
          <div className="flex flex-1 flex-col justify-center px-[var(--gutter)] pb-24">
            <p className="text-lg leading-relaxed text-ink-soft">Il carrello è vuoto.</p>
            <Link
              href="/shop"
              onClick={() => close(false)}
              className="mt-5 inline-flex items-center gap-1.5 self-start text-sm text-ink transition-colors hover:text-accent"
            >
              <span className="link-underline" data-active="true">
                Guarda lo Shop
              </span>
              <ArrowRight size={16} className="shrink-0" />
            </Link>
          </div>
        ) : (
          <>
            {/*
              Solo la lista scorre: il subtotale e il pulsante restano in
              fondo, sempre in vista, qualunque sia la lunghezza del carrello.
            */}
            <ul className="flex-1 overflow-y-auto overscroll-contain border-t border-line px-[var(--gutter)]">
              {voci.map((v, i) => (
                <Riga
                  key={chiaveVoce(v)}
                  voce={v}
                  indice={i}
                  aperto={open}
                  onNaviga={() => close(false)}
                />
              ))}
            </ul>

            <div className="border-t border-line px-[var(--gutter)] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2">
              <dl>
                <Conto etichetta="Subtotale" valore={prezzo(totaleCarrello(voci))} />
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-ink-faint">
                Spedizione e codice sconto alla cassa.
              </p>
              <Link
                href="/carrello"
                onClick={() => close(false)}
                className={`mt-5 w-full justify-center ${AZIONE}`}
              >
                Vai al carrello
                <ArrowRight size={16} className="shrink-0" />
              </Link>
            </div>
          </>
        )}
      </div>
    </>,
    document.body,
  );
}

/**
 * Una riga: la copertina in 4:5 come nella griglia, nome e formato, copie
 * per prezzo e l'importo. Le righe entrano scaglionate dal bordo destro, come
 * le voci del menu, con lo stesso passo di 70ms; in chiusura tutte insieme.
 */
function Riga({
  voce: v,
  indice,
  aperto,
  onNaviga,
}: {
  voce: VoceCarrello;
  indice: number;
  aperto: boolean;
  onNaviga: () => void;
}) {
  const href = prodottoHref({ categoria: v.categoria ?? "stampe", slug: v.slug });
  // Dopo la sesta riga non si aspetta più: sono fuori dallo schermo.
  const ritardo = aperto ? `${120 + Math.min(indice, 6) * 70}ms` : "0ms";

  return (
    <li
      style={{ transitionDelay: ritardo }}
      className="flex translate-x-5 gap-4 border-b border-line py-4 opacity-0 transition-[translate,opacity] duration-500 ease-[var(--ease-out-soft)] group-data-[open=true]/carrello:translate-x-0 group-data-[open=true]/carrello:opacity-100"
    >
      <Link
        href={href}
        onClick={onNaviga}
        tabIndex={-1}
        aria-hidden="true"
        className="block w-16 shrink-0 self-start overflow-hidden bg-paper-deep"
      >
        {v.immagine && (
          <Image
            src={v.immagine.url}
            alt=""
            width={v.immagine.width}
            height={v.immagine.height}
            sizes="64px"
            className="aspect-[4/5] w-full object-cover"
          />
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="flex items-baseline justify-between gap-4">
          <div className="min-w-0">
            <Link
              href={href}
              onClick={onNaviga}
              className="link-underline text-[0.9375rem] leading-snug text-ink transition-colors hover:text-accent"
            >
              {v.title}
            </Link>
            <p className="mt-1 text-sm text-ink-soft">{variante(v)}</p>
          </div>
          <p className="figures shrink-0 text-sm text-ink">{prezzo(v.prezzo * v.quantita)}</p>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <p className="figures text-xs text-ink-faint">
            {v.quantita} × {prezzo(v.prezzo)}
          </p>
          <button
            type="button"
            onClick={() => togli(v)}
            className="area-tocco text-xs text-ink-faint transition-colors hover:text-accent"
          >
            <span className="link-underline">Togli</span>
            <span className="sr-only">
              {" "}
              {v.title}, {variante(v)}
            </span>
          </button>
        </div>
      </div>
    </li>
  );
}
