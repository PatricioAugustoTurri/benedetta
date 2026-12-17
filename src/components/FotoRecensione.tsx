import Image from "@/components/Immagine";
import { caricatoreCloudinary, esCloudinary } from "@/lib/caricatoreCloudinary";
import type { Foto } from "@/lib/recensioni";

/**
 * La foto che ha mandato chi recensisce: la stampa appesa, in cornice, sul
 * suo muro. Esce nella sua forma, senza ritagli —una foto in verticale resta
 * verticale—, entro un'altezza che la tiene sotto le parole e non sopra:
 * la recensione la porta, non ne è portata. Tocca e si apre grande.
 */
export default function FotoRecensione({
  foto,
  autore,
  inEvidenza = false,
  className = "",
}: {
  foto: Foto;
  autore: string;
  /** Accanto alla voce in evidenza di About: lì la foto ha una colonna sua. */
  inEvidenza?: boolean;
  className?: string;
}) {
  const originale = esCloudinary(foto.url) ? caricatoreCloudinary({ src: foto.url, width: 1600 }) : foto.url;
  return (
    <a
      href={originale}
      target="_blank"
      rel="noopener"
      className={`group/foto block w-fit max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink ${className}`}
    >
      <Image
        src={foto.url}
        alt={`La foto di ${autore}`}
        width={foto.width}
        height={foto.height}
        sizes={inEvidenza ? "(min-width: 768px) 22rem, 90vw" : "20rem"}
        className={`h-auto w-auto max-w-full bg-paper-deep transition-opacity duration-300 group-hover/foto:opacity-90 ${inEvidenza ? "max-h-80 md:max-h-[26rem]" : "max-h-36 md:max-h-40"}`}
      />
      <span className="sr-only"> (si apre grande in un’altra scheda)</span>
    </a>
  );
}
