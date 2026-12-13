"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Plus } from "@/components/Icon";
import { LABEL } from "@/components/campo";

/** Il lato più lungo della foto che parte dal telefono. Basta e avanza per come esce nello Shop. */
const LATO = 1600;
/** Il tetto del server per una foto che arriva intera (vedi `inviaRecensioni`). */
const MAX_INTERA = 2.5 * 1024 * 1024;
const FORMATI = ["image/jpeg", "image/png", "image/webp"];

/**
 * La rimpicciolisce sul telefono prima di mandarla: una foto di un iPhone
 * pesa 3–6 MB, così ne pesa mezzo, sale in un attimo anche col 4G del
 * mercato, e perde per strada i metadati —la posizione GPS compresa—,
 * perché la tela del browser non se li porta dietro.
 */
async function rimpicciolisci(file: File): Promise<File> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scala = Math.min(1, LATO / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scala);
  const h = Math.round(bmp.height * scala);
  const tela = document.createElement("canvas");
  tela.width = w;
  tela.height = h;
  const ctx = tela.getContext("2d");
  if (!ctx) throw new Error("Niente tela.");
  // Il JPEG non ha trasparenza: senza un fondo, un PNG trasparente uscirebbe su nero.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => tela.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("La tela non ha dato la foto.");
  return new File([blob], "foto.jpg", { type: "image/jpeg" });
}

/**
 * La foto facoltativa di una recensione o di una testimonianza: dove l'ha
 * appesa, in che cornice, il ritratto in mano a chi l'ha ricevuto.
 *
 * Vuota è lo slot tratteggiato del sistema, l'unico posto dove una linea
 * tratteggiata vuol dire «qui si può aggiungere» (DESIGN.md). Scelta, la
 * foto si vede nella sua forma, senza ritagli: è il muro di qualcuno, non
 * una miniatura da allineare.
 */
export default function CampoFoto({
  nota,
  errore: erroreServer,
  onFile,
  onPreparo,
  className,
}: {
  /** Sotto lo slot vuoto: cosa fotografare e dove esce. */
  nota: string;
  errore?: string;
  onFile: (file: File | null) => void;
  onPreparo: (si: boolean) => void;
  className?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [anteprima, setAnteprima] = useState<{ url: string; w: number; h: number } | null>(null);
  const [preparo, setPreparo] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => () => {
    if (anteprima) URL.revokeObjectURL(anteprima.url);
  }, [anteprima]);

  async function scelta(file: File | undefined) {
    if (!file) return;
    setErrore(null);
    setPreparo(true);
    onPreparo(true);
    try {
      let pronta: File;
      try {
        pronta = await rimpicciolisci(file);
      } catch {
        // Il browser non l'ha saputa aprire (un HEIC sul computer, per
        // esempio): parte intera, se è di un formato che il server prende.
        if (!FORMATI.includes(file.type)) throw new Error("formato");
        if (file.size > MAX_INTERA) throw new Error("peso");
        pronta = file;
      }
      const url = URL.createObjectURL(pronta);
      const misure = await new Promise<{ w: number; h: number }>((ok) => {
        const img = new window.Image();
        img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => ok({ w: 4, h: 3 });
        img.src = url;
      });
      setAnteprima({ url, ...misure });
      onFile(pronta);
    } catch (e) {
      setErrore(
        e instanceof Error && e.message === "peso"
          ? "Questa foto è troppo pesante: scegline un’altra."
          : "Questa foto non si apre: prova con un’altra, in JPG o PNG.",
      );
      setAnteprima(null);
      onFile(null);
    } finally {
      setPreparo(false);
      onPreparo(false);
      if (input.current) input.current.value = "";
    }
  }

  function togli() {
    setAnteprima(null);
    setErrore(null);
    onFile(null);
    input.current?.focus();
  }

  const messaggio = errore ?? erroreServer;

  return (
    <div className={className}>
      <p id={`${id}-titolo`} className={LABEL}>
        Una foto <span className="normal-case tracking-normal">· se vuoi</span>
      </p>

      <div className="mt-3 flex items-center gap-5">
        <input
          ref={input}
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-labelledby={`${id}-titolo`}
          aria-describedby={`${id}-nota`}
          aria-invalid={Boolean(messaggio)}
          onChange={(e) => scelta(e.target.files?.[0])}
        />

        {anteprima ? (
          /* eslint-disable-next-line @next/next/no-img-element -- un blob locale, non c'è niente da ottimizzare */
          <img
            src={anteprima.url}
            alt="La foto che hai scelto"
            width={anteprima.w}
            height={anteprima.h}
            className="h-auto max-h-40 w-auto max-w-[60%] bg-paper-deep sm:max-h-48"
          />
        ) : (
          <label
            htmlFor={id}
            className="flex aspect-[4/5] w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-line bg-paper-deep/40 text-ink-faint transition-colors hover:border-ink-faint hover:text-ink sm:w-28 [input:focus-visible+&]:outline [input:focus-visible+&]:outline-2 [input:focus-visible+&]:outline-offset-2 [input:focus-visible+&]:outline-ink"
          >
            {preparo ? (
              <span className="label">Preparo…</span>
            ) : (
              <>
                <Plus size={20} />
                <span className="label">Foto</span>
              </>
            )}
          </label>
        )}

        <div className="min-w-0">
          <p id={`${id}-nota`} className={`text-sm leading-relaxed ${messaggio ? "text-accent" : "text-ink-soft"}`}>
            {messaggio ?? (anteprima ? "Esce accanto alle tue parole." : nota)}
          </p>
          {anteprima && (
            <p className="mt-3 flex gap-5 text-sm">
              <button
                type="button"
                onClick={() => input.current?.click()}
                className="link-underline cursor-pointer text-ink-soft transition-colors hover:text-ink"
              >
                Cambia<span className="sr-only"> la foto</span>
              </button>
              <button
                type="button"
                onClick={togli}
                className="link-underline cursor-pointer text-ink-soft transition-colors hover:text-accent"
              >
                Togli<span className="sr-only"> la foto</span>
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
