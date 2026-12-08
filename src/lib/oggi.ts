/**
 * Oggi a Foligno, «2026-12-10». Le date del negozio —l'avviso, gli sconti—
 * si leggono con l'ora italiana e non con quella del server, che può stare
 * in un altro fuso: uno sconto che finisce il 24 dicembre finisce a
 * mezzanotte in Italia.
 */
export function oggiInItalia(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date());
}

/** «2027-01-07» → «7 gennaio 2027». La data è un giorno, non un istante: niente fuso. */
export function giornoLungo(iso: string): string {
  return new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

const ELISA = { il: "l'", dal: "dall'", al: "all'", del: "dell'" } as const;

/**
 * La data con il suo articolo: «il 6 novembre», ma «l'8 novembre» e
 * «l'11 novembre», perché davanti a vocale l'articolo si elide. Lo stesso
 * per «dal/dall'», «al/all'», «del/dell'». La data arriva già scritta e
 * comincia dal giorno, con o senza l'ora dopo.
 */
export function conArticolo(articolo: keyof typeof ELISA, data: string): string {
  return /^(8|11)\s/.test(data) ? `${ELISA[articolo]}${data}` : `${articolo} ${data}`;
}
