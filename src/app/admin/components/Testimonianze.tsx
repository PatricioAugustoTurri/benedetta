"use client";

import { useActionState, useId, useRef } from "react";
import { Trash } from "@/components/Icon";
import Image from "@/components/Immagine";
import Stelle from "@/components/Stelle";
import type { Testimonianza } from "@/lib/testimonianze";
import type { EstadoFormulario } from "../actions";
import {
  aggiungiTestimonianzaAzione,
  cancellaTestimonianzaAzione,
  togliFotoTestimonianzaAzione,
} from "../shop/actions";
import { CONTROL, LABEL } from "./campo";
import InEvidenza from "./InEvidenza";

/**
 * Le testimonianze di un servizio, nell'admin: quelle che ci sono, ognuna con
 * il suo cestino, e il modulo per aggiungerne una. Si copiano da quello che le
 * hanno scritto —mail, messaggi, recensioni— con il permesso di chi le ha
 * scritte.
 *
 * Accanto, il QR (`qr`): le testimonianze che arrivano da lì entrano nella
 * lista da sole, con le stelle, e si cancellano allo stesso modo.
 */
export default function Testimonianze({
  servizio,
  lista,
  qr,
  inEvidenza = null,
}: {
  servizio: string;
  lista: Testimonianza[];
  qr?: React.ReactNode;
  /** La chiave della voce in grande in About («t4»), se è una di queste. */
  inEvidenza?: string | null;
}) {
  const modulo = useRef<HTMLFormElement>(null);
  const [esito, azione, inCorso] = useActionState<EstadoFormulario, FormData>(async (p, fd) => {
    const r = await aggiungiTestimonianzaAzione(p, fd);
    if (r.ok) modulo.current?.reset();
    return r;
  }, {});
  const base = useId();

  return (
    <section aria-labelledby={`${base}-h`} className="mt-16 grid gap-12 border-t border-line pt-10 md:grid-cols-12 md:gap-16">
      <div className="md:col-span-7">
        <h2 id={`${base}-h`} className="display-section font-display text-xl leading-tight">
          Testimonianze
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-ink-faint">
          Escono nella pagina del servizio, dalla più recente, e in fondo ad About con le recensioni
          dello Shop. Senza testimonianze la sezione non si vede.
        </p>

        {lista.length > 0 && (
          <ul className="mt-5 border-t border-line">
            {lista.map((t) => (
              <li key={t.id} className="flex gap-4 border-b border-line py-4">
                {t.foto && (
                  <a href={t.foto.url} target="_blank" rel="noopener" className="shrink-0 self-start" title="Apri la foto">
                    <Image
                      src={t.foto.url}
                      alt={`La foto di ${t.autore}`}
                      width={t.foto.width}
                      height={t.foto.height}
                      sizes="64px"
                      className="h-auto max-h-16 w-auto max-w-16 bg-paper-deep"
                    />
                  </a>
                )}
                <div className="min-w-0 flex-1">
                  {t.voto != null && (
                    <div className="mb-1.5 text-xs">
                      <Stelle voto={t.voto} />
                    </div>
                  )}
                  <p className="text-sm leading-relaxed text-ink">«{t.testo}»</p>
                  <p className="mt-1.5 text-xs text-ink-faint">
                    {t.autore}
                    {t.dettaglio && ` · ${t.dettaglio}`}
                    {t.dalQr && " · dal QR"}
                  </p>
                  <div className="mt-1.5">
                    <InEvidenza tipo="testimonianza" id={t.id} autore={t.autore} attiva={inEvidenza === `t${t.id}`} />
                  </div>
                  {t.foto && (
                    <form action={togliFotoTestimonianzaAzione} className="mt-1.5">
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="servizio" value={servizio} />
                      <button
                        type="submit"
                        className="link-underline text-xs text-ink-faint transition-colors hover:text-accent"
                      >
                        Togli la foto<span className="sr-only"> di {t.autore}</span>
                      </button>
                    </form>
                  )}
                </div>
                <form action={cancellaTestimonianzaAzione}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="servizio" value={servizio} />
                  <button
                    type="submit"
                    title="Cancella"
                    className="flex h-8 w-8 items-center justify-center text-ink-faint transition-colors hover:text-accent"
                  >
                    <span className="sr-only">Cancella la testimonianza di {t.autore}</span>
                    <Trash size={15} />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <form ref={modulo} action={azione} className="mt-8 space-y-6">
          <input type="hidden" name="servizio" value={servizio} />
          <div className="group/campo">
            <label htmlFor={`${base}-t`} className={`${LABEL} group-has-[:focus]/campo:text-ink`}>
              Cosa ti hanno scritto
            </label>
            <textarea
              id={`${base}-t`}
              name="testo"
              rows={3}
              maxLength={800}
              required
              className={`${CONTROL} mt-2 field-sizing-content resize-y text-sm leading-relaxed`}
            />
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="group/campo">
              <label htmlFor={`${base}-a`} className={`${LABEL} group-has-[:focus]/campo:text-ink`}>
                Chi
              </label>
              <input id={`${base}-a`} name="autore" maxLength={80} required placeholder="Giulia" autoComplete="off" className={`${CONTROL} mt-1 py-1.5 text-sm`} />
            </div>
            <div className="group/campo">
              <label htmlFor={`${base}-d`} className={`${LABEL} group-has-[:focus]/campo:text-ink`}>
                Dettaglio
              </label>
              <input id={`${base}-d`} name="dettaglio" maxLength={80} placeholder="Ritratto di famiglia, 2025" autoComplete="off" className={`${CONTROL} mt-1 py-1.5 text-sm`} />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="submit"
              disabled={inCorso}
              className="border border-ink bg-ink px-4 py-2 text-xs text-paper transition-opacity hover:opacity-85 disabled:opacity-50"
            >
              {inCorso ? "Un momento…" : "Aggiungi la testimonianza"}
            </button>
            {esito.error && <p role="alert" className="text-xs text-accent">{esito.error}</p>}
            {esito.ok && <p role="status" className="text-xs text-ink-soft">Aggiunta.</p>}
          </div>
        </form>
      </div>

      {qr && <div className="md:col-span-4 md:col-start-9">{qr}</div>}
    </section>
  );
}
