// The sentences the matching, date and checklist code builds are written in Spanish (lib/arte/dates.ts, match.ts,
// eligibility.ts, completeness.ts). Rather than thread a language through every function and its tests, the page
// translates them when it shows them in English. A sentence with no rule here stays in Spanish: the test lists them all.
import { DISCIPLINES } from "./disciplines";
import type { Lang } from "./i18n";

const MON: Record<string, string> = { ene: "Jan", feb: "Feb", mar: "Mar", abr: "Apr", may: "May", jun: "Jun", jul: "Jul", ago: "Aug", sep: "Sep", sept: "Sep", set: "Sep", oct: "Oct", nov: "Nov", dic: "Dec" };
const MONTH: Record<string, string> = { enero: "January", febrero: "February", marzo: "March", abril: "April", mayo: "May", junio: "June", julio: "July", agosto: "August", septiembre: "September", octubre: "October", noviembre: "November", diciembre: "December" };
// "15 dic" (formatDay in Spanish) -> "Dec 15"
const day = (s: string) => s.replace(/\b(\d{1,2}) (ene|feb|mar|abr|may|jun|jul|ago|sept?|set|oct|nov|dic)\.?(?![\p{L}])/gu, (_, d, m) => `${MON[m]} ${d}`);

// the third element marks a dates.ts sentence: only there are "15 dic" and month names dates and not part of a name
const KIND = { galería: "gallery", museo: "museum", institución: "institution", fundación: "foundation", programa: "program", espacio: "space", "centro cultural": "cultural centre" };
const IMPORT_ERR: Record<string, string> = { "no existe esa cuenta": "no such account", "Instagram no respondió": "Instagram did not respond", "usuario inválido": "invalid username", "Instagram no configurado en este entorno": "Instagram not set up here", "URL inválida": "invalid URL", "no responde": "not responding" };

const RULES: [RegExp, string, boolean?][] = [
  // dates.ts: where a call stands
  [/^Cierra en (\d+) días · (.+)$/, "Closes in $1 days · $2", true],
  [/^Cierra mañana$/, "Closes tomorrow", true],
  [/^Cierra hoy$/, "Closes today", true],
  [/^Abre el (.+) · cierre a confirmar$/, "Opens $1 · closing date to be confirmed", true],
  [/^Abre el (.+) · cierra el (.+)$/, "Opens $1 · closes $2", true],
  [/^Recurrente · ventana típica: (.+)$/, "Recurring · usual window: $1", true],
  [/^Recurrente · fecha a confirmar$/, "Recurring · date to be confirmed", true],
  [/^Cerró el (.+) · vuelve: (.+)$/, "Closed $1 · comes back: $2", true],
  [/^Cerró el (.+)$/, "Closed $1", true],
  [/^Fecha a confirmar \(la fuente indica (.+) de (\d{4})\)$/, "Date to be confirmed (the source says $1 $2)", true],
  [/^Su convocatoria suele ser en esta época \((.+)\) · confirmá la fecha en su sitio$/, "Its call usually opens around this time ($1) · confirm the date on its website", true],
  [/^Suele estar abierta en esta época \((.+)\) · confirmá la fecha en su sitio$/, "It is usually open around this time ($1) · confirm the date on its website", true],
  [/^Su convocatoria suele ser en (\p{L}+) \((.+?)\)(?: · la última cerró el (.+?))? · fecha a confirmar$/u, "Its call is usually in $1 ($2)§$3 · date to be confirmed", true],
  [/^Suele abrir en (\p{L}+) \((.+?)\)(?: · la última cerró el (.+?))? · fecha a confirmar$/u, "It usually opens in $1 ($2)§$3 · date to be confirmed", true],
  // match.ts: why a call fits
  [/^Es de (.+), no de artes visuales$/, "It is for $1, not visual arts"],
  [/^Tiene foco en arte y tecnología, como tu obra$/, "It focuses on art and technology, like your work"],
  [/^Conecta con tu obra: (.+)$/, "Connects with your work: $1"],
  [/^Buen tipo de oportunidad para tu momento de carrera$/, "A good kind of opportunity for your career stage"],
  [/^Programa de referencia internacional$/, "An international reference program"],
  [/^Referencia en la escena argentina$/, "A reference in the Argentine scene"],
  [/^La organiza (.+), que ya es parte de tu escena$/, "Organized by $1, already part of your scene"],
  [/^Pasaron por acá artistas de práctica parecida a la tuya: (.+)$/, "Artists with a practice like yours have been here: $1"],
  [/^Pasó por acá alguien de práctica parecida a la tuya: (.+)$/, "Someone with a practice like yours has been here: $1"],
  [/^Con apoyo económico: te pagan o te cubren el viaje$/, "Funded: they pay you or cover your travel"],
  [/^Sin costo de residencia$/, "No residency fee"],
  [/^Llegás justo: necesitás ~(\d+) días$/, "Tight timing: you need ~$1 days"],
  [/^Por su calendario habitual, conviene prepararla ahora$/, "Given its usual calendar, it is worth preparing it now"],
  [/^Abre pronto: podés prepararla con tiempo$/, "Opens soon: you can prepare it ahead"],
  [/^Para agendar: vuelve a abrir$/, "Save the date: it opens again"],
  // eligibility.ts
  [/^Restringida a artistas de otra nacionalidad$/, "Restricted to artists of another nationality"],
  [/^Pide otra nacionalidad$/, "Requires another nationality"],
  [/^Pide residencia en otro país$/, "Requires residence in another country"],
  [/^Confirmá tu año de nacimiento: tiene límite de edad$/, "Confirm your year of birth: it has an age limit"],
  [/^Pide edad mínima de (\d+)$/, "Minimum age $1"],
  [/^Supera la edad máxima \((\d+)\)$/, "Over the maximum age ($1)"],
  [/^Es para otro momento de carrera$/, "It is for a different career stage"],
  // completeness.ts: what to do next on the profile
  [/^obras \(subí al menos 6 con imagen\)$/, "works (upload at least 6 with an image)"],
  [/^obras \(tenés (\d+), sumá hasta 6\)$/, "works (you have $1, add up to 6)"],
  [/^statement$/, "statement"],
  [/^bio corta$/, "short bio"],
  [/^bio larga$/, "long bio"],
  [/^bio corta en inglés$/, "short bio in English"],
  [/^statement en inglés$/, "statement in English"],
  [/^fichas técnicas \((\d+) obras sin técnica o medidas\)$/, "technical details ($1 works without technique or size)"],
  [/^imágenes en todas las obras$/, "images on every work"],
  [/^CV \(formación, muestras, premios\)$/, "CV (education, shows, prizes)"],
  [/^nombre$/, "name"],
  [/^año de nacimiento y ciudad$/, "year of birth and city"],
  [/^web o Instagram$/, "website or Instagram"],
  [/^disciplinas y temas de tu obra$/, "disciplines and themes of your work"],
  // checklist.ts: the steps of an application (stored with the application, in Spanish)
  [/^Leer las bases oficiales$/, "Read the official guidelines"],
  [/^Estudiar al jurado y a los artistas que quedaron antes$/, "Study the jury and the artists selected before"],
  [/^Proyecto$/, "Project"], [/^Presupuesto$/, "Budget"], [/^Biografía$/, "Biography"], [/^Carta de motivación$/, "Cover letter"],
  [/^Seleccionar (\d+) obras con ficha$/, "Select $1 works with technical details"],
  [/^Armar portfolio \/ dossier$/, "Put together the portfolio / dossier"],
  [/^Pagar inscripción \((.+)\)$/, "Pay the entry fee ($1)"],
  [/^Exportar el dossier y revisarlo$/, "Export the dossier and review it"],
  [/^Enviar postulación$/, "Send the application"],
  // ai-answer.ts
  [/^Llegaste al límite de borradores con IA por hoy\. Mañana podés seguir\.$/, "You reached today's limit of AI drafts. You can continue tomorrow."],
  [/^No pudimos generarlo ahora\. Probá de nuevo en un momento\.$/, "We couldn't generate it now. Try again in a moment."],
  // discover.ts: why a space or artist is close to you
  [/^seguís a esta persona en Instagram$/, "you follow them on Instagram"], [/^lo seguís en Instagram$/, "you follow them on Instagram"], [/^la seguís en Instagram$/, "you follow it on Instagram"],
  [/^comparten (galería|museo|institución|fundación|programa|espacio|centro cultural) (.+)$/, "you share the §k$1 $2"],
  [/^vínculo con (galería|museo|institución|fundación|programa|espacio|centro cultural) (.+)$/, "linked to the §k$1 $2"],
  [/^temas en común: (.+)$/, "themes in common: $1"],
  [/^(\d+) artistas de práctica parecida mostraron acá en (\d+)$/, "$1 artists with a similar practice showed here in $2"],
  [/^(\d+) artistas de práctica parecida mostraron acá desde (\d+)$/, "$1 artists with a similar practice have shown here since $2"],
  [/^(.+), de práctica parecida, mostró acá en (\d+)$/, "$1, with a similar practice, showed here in $2"],
  [/^ya trabajaste con est[ea] (galería|museo|institución|fundación|programa|espacio|centro cultural)$/, "you already worked with this §k$1"],
  [/^expuso 1 artista que seguís$/, "1 artist you follow showed there"], [/^expusieron (\d+) artistas que seguís$/, "$1 artists you follow showed there"],
  [/^conexión con (\d+) artistas? que seguís$/, "connected to $1 artist(s) you follow"],
  // the import routes: what the onboarding and Descubrir show when Instagram or a website can't be read
  [/^Ya lo intentamos hace unos minutos\. Probá de nuevo en un rato\.$/, "We already tried a few minutes ago. Try again in a while."],
  [/^Cargá tu Instagram en el perfil primero\.$/, "Add your Instagram to your profile first."],
  [/^Instagram no respondió\. Probá de nuevo en unos minutos\.$/, "Instagram did not respond. Try again in a few minutes."],
  [/^Ya leímos tu Instagram hace unos minutos\. Probá de nuevo en un rato o completá a mano\.$/, "We already read your Instagram a few minutes ago. Try again in a while or fill it in by hand."],
  [/^No pude leer tu Instagram \((.+)\)\. Podés completar a mano\.$/, "Couldn't read your Instagram ($1). You can fill it in by hand."],
  [/^No pude leer tu web \((.+)\)\.$/, "Couldn't read your website ($1)."],
  [/^no autenticado$/, "not signed in"],
  // history.ts: what else a juror does
  [/^Jurado de (.+)$/, "Juror of $1"], [/^Curó (.+)$/, "Curated $1"], [/^Dirige (.+)$/, "Directs $1"], [/^Trabaja en (.+)$/, "Works at $1"], [/^Fundó (.+)$/, "Founded $1"],
  // labels: a call's state, its cost, its kind
  [/^abierta$/, "open"], [/^cierra hoy$/, "closes today"], [/^próxima$/, "upcoming"], [/^cerrada$/, "closed"], [/^recurrente$/, "recurring"],
  [/^con apoyo económico$/, "funded"], [/^sin costo$/, "free"], [/^costo bajo$/, "low cost"],
  [/^beca$/i, "grant"], [/^residencia$/i, "residency"], [/^premio$/i, "prize"], [/^salón$/i, "salon"], [/^convocatoria$/i, "open call"],
  [/^open call$/i, "open call"], [/^concurso$/i, "competition"], [/^subsidio$/i, "grant"], [/^clínica$/i, "critique program"],
  [/^programa$/i, "program"], [/^taller$/i, "workshop"], [/^feria$/i, "fair"], [/^bienal$/i, "biennial"], [/^muestra$/i, "exhibition"],
];

// "dibujo, grabado o arte y tecnología" -> "drawing, printmaking or art and technology"
const NAMES = Object.values(DISCIPLINES);
const disciplines = (s: string) => s.split(", ").map((part) => part.split(" o ").map((d) => NAMES.find(([es]) => es === d)?.[1] ?? d).join(" or ")).join(", ");

/** The English for a sentence built in Spanish by the app's own code, or the sentence as is. */
export function en(s: string): string {
  const gap = /^Completar perfil: (.+)$/.exec(s);
  if (gap) return `Complete profile: ${en(gap[1])}`;
  const also = /^también trabaja en (.+)$/.exec(s);
  if (also) return `also works in ${disciplines(also[1])}`;
  const asks = /^(Es para tu disciplina: |Pide )(.+?)(, que no vemos en tu obra)?$/.exec(s);
  if (asks && (asks[3] || asks[1] !== "Pide ")) return `${asks[3] ? "It asks for" : "It is for your discipline:"} ${disciplines(asks[2])}${asks[3] ? ", which we do not see in your work" : ""}`;
  for (const [re, to, date] of RULES) {
    if (!re.test(s)) continue;
    // §k marks the kind of place in the two discover rules: the place's own name after it is left alone
    const out = s.replace(re, to).replace(/§k(galería|museo|institución|fundación|programa|espacio|centro cultural)/, (_, k: string) => (KIND as Record<string, string>)[k])
      .replace(/\((no existe esa cuenta|Instagram no respondió|usuario inválido|Instagram no configurado en este entorno|URL inválida|no responde)\)/, (_, m: string) => `(${IMPORT_ERR[m]})`);
    if (!date) return out;
    return day(out)
      .replace(/§([^·]+?)(?= ·)/, (_, last) => ` · the last one closed ${day(last).replace(/ de (\d{4})$/, " $1")}`)
      .replace(/§/, "")
      .replace(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/g, (m) => MONTH[m]);
  }
  return s;
}

/** `const L = say(lang)`: shows the app's Spanish sentences in the page's language. */
export const say = (lang: Lang) => (s: string) => (lang === "en" ? en(s) : s);
