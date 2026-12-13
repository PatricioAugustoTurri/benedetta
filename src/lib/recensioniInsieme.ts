/**
 * Le categorie che si recensiscono tutte insieme, con il loro nome nella
 * recensione: oggi le stampe (cliente, 2026-12-13). Chi le compra ne prende
 * quasi sempre più d'una, e la recensione —e il QR— è una per tutte.
 *
 * Puro, senza database: lo usa anche la griglia dell'admin, che gira nel
 * browser. Il resto sta in `recensioni.ts`.
 */
export const INSIEME: Record<string, string> = { stampe: "Le stampe" };

export const siRecensisceInsieme = (categoria: string) => Object.hasOwn(INSIEME, categoria);
