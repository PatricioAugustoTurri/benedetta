"use client";

import { useEffect, useRef } from "react";
import { Stampante } from "@/components/Icon";

/**
 * Il pulsante della distinta. La pagina si apre dal «Stampa» dell'ordine
 * proprio per essere stampata, quindi la finestra di stampa parte da sola
 * appena il foglio è disegnato; il pulsante resta per una seconda copia o
 * per chi ha chiuso la finestra troppo presto.
 *
 * Aspetta i caratteri: stampare prima che Geist arrivi fa uscire il foglio
 * nel carattere di riserva.
 */
export default function StampaOrdine({ subito }: { subito: boolean }) {
  const partita = useRef(false);

  useEffect(() => {
    if (!subito || partita.current) return;
    partita.current = true;
    let annullata = false;
    document.fonts.ready.then(() => {
      if (!annullata) window.print();
    });
    return () => {
      annullata = true;
      partita.current = false;
    };
  }, [subito]);

  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 whitespace-nowrap bg-ink px-6 py-3 text-sm text-paper transition-opacity hover:opacity-85"
    >
      <Stampante size={18} className="shrink-0" />
      Stampa
    </button>
  );
}
