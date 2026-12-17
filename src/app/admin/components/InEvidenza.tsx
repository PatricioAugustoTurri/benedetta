import type { TipoVoce } from "@/lib/voci";
import { evidenziaAzione } from "../actions";

/**
 * Il gesto che mette una recensione o una testimonianza in grande in fondo
 * ad About. Una in tutto il sito: quella segnata lo dice in terracotta —una
 * parola sola, come vuole DESIGN.md— e si toglie da lì.
 */
export default function InEvidenza({
  tipo,
  id,
  autore,
  attiva,
}: {
  tipo: TipoVoce;
  id: number;
  autore: string;
  attiva: boolean;
}) {
  return (
    <form action={evidenziaAzione} className="flex flex-wrap items-baseline gap-x-2 text-xs">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={id} />
      {attiva ? (
        <>
          <span className="text-accent">In evidenza su About</span>
          <button
            type="submit"
            name="togli"
            value="1"
            className="link-underline text-ink-faint transition-colors hover:text-ink"
          >
            Togli<span className="sr-only"> {autore} dall&apos;evidenza</span>
          </button>
        </>
      ) : (
        <button type="submit" className="link-underline text-ink-faint transition-colors hover:text-ink">
          Metti in evidenza su About<span className="sr-only">: le parole di {autore}</span>
        </button>
      )}
    </form>
  );
}
