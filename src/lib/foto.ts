/**
 * La foto che accompagna una recensione o una testimonianza: dove ha appeso
 * la stampa, il ritratto incorniciato. Vive su Cloudinary, in
 * `illustrando/recensioni` (vedi `caricaFotoRecensione`); nel database c'è
 * solo questo.
 */
export type Foto = { url: string; width: number; height: number; publicId: string };

/** Legge la colonna `foto` senza crederci: quello che non ha la forma giusta è nessuna foto. */
export function leggiFoto(v: unknown): Foto | null {
  if (!v || typeof v !== "object") return null;
  const f = v as Record<string, unknown>;
  if (typeof f.url !== "string" || !Number(f.width) || !Number(f.height)) return null;
  return { url: f.url, width: Number(f.width), height: Number(f.height), publicId: String(f.publicId ?? "") };
}
