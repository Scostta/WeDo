import { addDays, addMonths, format, isValid, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fromLocalInputs, localDate, TIME_ZONE } from "@/lib/dates";
import type { Points } from "@/lib/points";
import type { RepeatRule } from "@/lib/recurrence";
import { guessCategory, type CategoryRef, type HistoryItem } from "./categories";
import { fold, NUMBER, toNumber, words } from "./normalize";

export type ParseMember = { id: string; name: string };

export type ParseContext = {
  now: Date;
  me: string;
  members: ParseMember[];
  categories: CategoryRef[];
  /** Recent tasks of the group, newest first (for «last use» categories). */
  history?: HistoryItem[];
  /** Reminder for tasks with a time when the text doesn't say one. */
  defaultRemindMinutes?: number | null;
  tz?: string;
};

export type SpanKind = "person" | "when" | "remind" | "repeat" | "points";
/** A recognized part of the text (positions on the original text). */
export type Span = { start: number; end: number; kind: SpanKind };

export type ParsedTask = {
  title: string;
  /** null: unassigned («sin asignar», «quien pueda», «cualquiera»); nobody named: me. */
  assigneeId: string | null;
  dueAt: string | null;
  allDay: boolean;
  categoryId: string | null;
  remindMinutes: number | null;
  repeatRule: RepeatRule | null;
  /** 1 unless the text says otherwise («3 puntos», «vale 5», «tarea grande»). */
  points: Points;
  spans: Span[];
};

const WEEKDAYS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]; // ISO 1..7
const WEEKDAY = `lunes|martes|miercoles|jueves|viernes|sabados?|domingos?`;
/** «sábados» → «sábado» (only weekend days have a plural with -s). */
const weekdayIndex = (name: string) => WEEKDAYS.indexOf(name.replace(/^(sabado|domingo)s$/, "$1")) + 1;

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTH = `${MONTHS.join("|")}|setiembre`;

type Period = "manana" | "mediodia" | "tarde" | "noche" | "madrugada";
const PERIOD_DEFAULT_HOUR: Record<Period, number> = { manana: 9, mediodia: 14, tarde: 18, noche: 21, madrugada: 3 };

/** Irregular (or spelling-changing) subjunctives from voice («que Marcos haga…») → infinitive. */
const SUBJUNCTIVE: Record<string, string> = {
  haga: "hacer", hagan: "hacer", ponga: "poner", pongan: "poner", recoja: "recoger", recojan: "recoger",
  traiga: "traer", traigan: "traer", vaya: "ir", vayan: "ir", barra: "barrer", barran: "barrer",
  friegue: "fregar", frieguen: "fregar", tienda: "tender", tiendan: "tender", saque: "sacar", saquen: "sacar",
  pague: "pagar", paguen: "pagar", llegue: "llegar", juegue: "jugar", cuelgue: "colgar", riegue: "regar",
  rieguen: "regar", escriba: "escribir", lea: "leer", coja: "coger", cojan: "coger", vuelva: "volver",
  devuelva: "devolver", encienda: "encender", pida: "pedir", abra: "abrir", cierre: "cerrar", envie: "enviar",
  empiece: "empezar", busque: "buscar", aparque: "aparcar", explique: "explicar", toque: "tocar", limpie: "limpiar",
};

/** Marks recognized text as used, so later rules and the title skip it. */
class Cursor {
  private used: boolean[];
  readonly spans: Span[] = [];
  readonly folded: string;

  constructor(readonly text: string) {
    this.folded = fold(text);
    this.used = Array.from({ length: text.length }, () => false);
  }

  take(re: RegExp, kind?: SpanKind): RegExpExecArray | null {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(this.folded))) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      const start = m.index;
      const end = start + m[0].length;
      if (this.used.slice(start, end).some(Boolean)) continue;
      for (let i = start; i < end; i++) this.used[i] = true;
      if (kind) this.spans.push({ start, end, kind });
      return m;
    }
    return null;
  }

  /** The text that wasn't recognized (used characters become spaces). */
  /** Records a span by hand (when only part of a match should be highlighted). */
  mark(start: number, end: number, kind: SpanKind) {
    this.spans.push({ start, end, kind });
  }

  rest(): string {
    return [...this.text].map((ch, i) => (this.used[i] ? " " : ch)).join("");
  }
}

function durationMinutes(m: RegExpExecArray): number | null {
  const [, half, quarter, hourAndHalf, n, unit] = m;
  if (half) return 30;
  if (quarter) return 15;
  if (hourAndHalf) return 90;
  if (!n || !unit) return null;
  const value = toNumber(n);
  if (Number.isNaN(value)) return null;
  if (unit.startsWith("d")) return value * 1440;
  if (unit.startsWith("h")) return value * 60;
  return value;
}

const DURATION = `(media\\s+hora)|(un\\s+cuarto\\s+de\\s+hora)|((?:una\\s+)?hora\\s+y\\s+media)|(${NUMBER})\\s+(minutos?|mins?|horas?|h|dias?)`;
const REMIND_TRIGGER = `(?:y\\s+)?(?:que\\s+)?(?:(?:me|nos|te|le|les)\\s+)?(?:avis[a-z]*|recuerd[a-z]*)|con\\s+(?:un\\s+)?aviso(?:\\s+de)?`;

function parseRemind(c: Cursor): number | null {
  const atTime = c.take(words(`(?:${REMIND_TRIGGER})\\s+(?:a\\s+la\\s+hora|en\\s+el\\s+momento)`), "remind");
  if (atTime) return 0;
  const m = c.take(words(`(?:${REMIND_TRIGGER})\\s+(?:(?:con|de)\\s+)?(?:${DURATION})\\s+antes`), "remind");
  return m ? durationMinutes(m) : null;
}

// Only 1, 3 or 5: «2 puntos» stays in the title.
const POINTS_NUMBER = "1|3|5|un|uno|una|tres|cinco";

/** «3 puntos», «un punto», «vale 5 (puntos)», «tarea grande» (3), «tarea muy grande» (5). */
function parsePoints(c: Cursor): Points | null {
  const m = c.take(
    words(
      `vale\\s+(${POINTS_NUMBER})(?:\\s+puntos?)?(?!\\s*(?:euros?|pavos|€))|(${POINTS_NUMBER})\\s+puntos?`,
    ),
    "points",
  );
  if (m) {
    const n = toNumber(m[1] ?? m[2]!);
    return n === 3 || n === 5 ? n : 1;
  }
  if (c.take(words(`tarea\\s+muy\\s+grande`), "points")) return 5;
  if (c.take(words(`tarea\\s+grande`), "points")) return 3;
  return null;
}

function parseRepeat(c: Cursor): { rule: RepeatRule; weekday?: number } | null {
  const weekday = c.take(words(`(?:cada|todos\\s+los)\\s+(${WEEKDAY})`), "repeat");
  if (weekday) return { rule: "weekly", weekday: weekdayIndex(weekday[1]!) };
  if (c.take(words(`cada\\s+dia|todos\\s+los\\s+dias|a\\s+diario|diariamente`), "repeat")) return { rule: "daily" };
  if (c.take(words(`cada\\s+semana|todas\\s+las\\s+semanas|semanalmente`), "repeat")) return { rule: "weekly" };
  if (c.take(words(`cada\\s+mes|todos\\s+los\\s+meses|mensualmente`), "repeat")) return { rule: "monthly" };
  return null;
}

type Time = { hour: number; minute: number; period: Period | null };

function parseTime(c: Cursor): { time: Time | null; period: Period | null; today: boolean } {
  let today = false;
  let period: Period | null = null;

  // «a las 7 y media de la tarde», «a la una», «a las 19h», «a las 8:30»
  const at = c.take(
    words(
      `a\\s+las?\\s+(${NUMBER})(?:\\s*(?::|\\.|h)\\s*(\\d{2})|\\s+y\\s+(media|cuarto|\\d{1,2})|\\s+menos\\s+(cuarto|\\d{1,2}))?(?:\\s*h(?:oras)?)?(?:\\s+(?:de\\s+la\\s+(manana|tarde|noche|madrugada)|en\\s+punto))?`,
    ),
    "when",
  );
  // «19:30», «19.30h», «19h»
  const clock = at ? null : c.take(words(`(\\d{1,2})\\s*(?::|\\.)\\s*(\\d{2})(?:\\s*h)?|(\\d{1,2})\\s*h`), "when");

  // «esta tarde» (also means today), «por la mañana», «a mediodía»
  const thisPart = c.take(words(`esta\\s+(manana|tarde|noche)`), "when");
  if (thisPart) {
    today = true;
    period = thisPart[1] as Period;
  } else {
    const part = c.take(words(`(?:por|de)\\s+la\\s+(manana|tarde|noche)|(?:a|al)\\s+(mediodia)`), "when");
    if (part) period = (part[1] ?? part[2]) as Period;
  }

  let time: Time | null = null;
  if (at) {
    let hour = toNumber(at[1]!);
    let minute = at[2] ? Number(at[2]) : 0;
    if (at[3]) minute = at[3] === "media" ? 30 : at[3] === "cuarto" ? 15 : Number(at[3]);
    if (at[4]) {
      hour -= 1;
      minute = 60 - (at[4] === "cuarto" ? 15 : Number(at[4]));
    }
    time = { hour, minute, period: (at[5] as Period | undefined) ?? null };
  } else if (clock) {
    time = clock[3]
      ? { hour: Number(clock[3]), minute: 0, period: null }
      : { hour: Number(clock[1]), minute: Number(clock[2]), period: null };
  }
  if (time && (time.hour > 24 || time.minute > 59 || Number.isNaN(time.hour))) time = null;
  return { time, period, today };
}

/** 24h hour from what was said. Without a part of the day, 1–7 are afternoon (people rarely plan tasks at 5 a.m.). */
function to24h(hour: number, period: Period | null): number {
  if (hour === 24) return 0;
  if (hour > 12) return hour;
  switch (period) {
    case "manana":
    case "madrugada":
      return hour === 12 ? 12 : hour;
    case "mediodia":
    case "tarde":
      return hour < 12 ? hour + 12 : hour;
    case "noche":
      return hour === 12 ? 0 : hour >= 6 ? hour + 12 : hour;
    default:
      return hour >= 1 && hour <= 7 ? hour + 12 : hour;
  }
}

function plusDays(today: string, days: number) {
  return format(addDays(parseISO(today), days), "yyyy-MM-dd");
}

function nextWeekday(today: string, todayIso: number, target: number, includeToday: boolean) {
  let diff = (target - todayIso + 7) % 7;
  if (diff === 0 && !includeToday) diff = 7;
  return plusDays(today, diff);
}

function parseDate(c: Cursor, today: string, todayIso: number): string | null {
  const prefix = `(?:(?:para|antes\\s+de|hasta)\\s+)?`;
  const datePrefix = `(?:(?:para\\s+el|antes\\s+del?|hasta\\s+el|el|este|esta)\\s+)?`;

  if (c.take(words(`${prefix}pasado\\s+manana`), "when")) return plusDays(today, 2);
  if (c.take(words(`${prefix}manana`), "when")) return plusDays(today, 1);
  if (c.take(words(`${prefix}hoy`), "when")) return today;

  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  const build = (y: number, m: number, d: number) => {
    const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const parsed = parseISO(iso);
    return isValid(parsed) && format(parsed, "yyyy-MM-dd") === iso ? iso : null;
  };
  // «el 14»: this month if it hasn't passed yet, otherwise next month.
  const upcomingDay = (d: number) => {
    if (d >= day) return build(year, month, d);
    const next = addMonths(parseISO(`${year}-${String(month).padStart(2, "0")}-01`), 1);
    return build(next.getFullYear(), next.getMonth() + 1, d);
  };

  // «el lunes 14»: the number is the day of the month (not «lunes 14h», «lunes 14:30» or «lunes 14 de…»).
  const weekday = c.take(
    words(
      `${datePrefix}(?:proximo\\s+)?(${WEEKDAY})(?:\\s+(?:dia\\s+)?(\\d{1,2})(?![0-9]|\\s*(?:h|:|de(?![a-z]))))?(?:\\s+que\\s+viene)?`,
    ),
    "when",
  );
  if (weekday?.[2]) return upcomingDay(Number(weekday[2]));
  if (weekday) return nextWeekday(today, todayIso, weekdayIndex(weekday[1]!), false);
  if (c.take(words(`${datePrefix}(?:finde|fin\\s+de\\s+semana)`), "when")) {
    return todayIso >= 6 ? today : nextWeekday(today, todayIso, 6, false);
  }
  const inDays = c.take(words(`(?:dentro\\s+de|en)\\s+(${NUMBER})\\s+dias?`), "when");
  if (inDays) return plusDays(today, toNumber(inDays[1]!));
  if (c.take(words(`(?:dentro\\s+de|en)\\s+una\\s+semana|${datePrefix}semana\\s+que\\s+viene|${datePrefix}proxima\\s+semana`), "when")) {
    return plusDays(today, 7);
  }

  const dayMonth = c.take(words(`${datePrefix}(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MONTH})`), "when");
  if (dayMonth) {
    const m = dayMonth[2] === "setiembre" ? 9 : MONTHS.indexOf(dayMonth[2]!) + 1;
    const d = Number(dayMonth[1]);
    const thisYear = build(year, m, d);
    return thisYear && thisYear >= today ? thisYear : build(year + 1, m, d);
  }
  const slash = c.take(words(`${datePrefix}(\\d{1,2})/(\\d{1,2})`), "when");
  if (slash) {
    const thisYear = build(year, Number(slash[2]), Number(slash[1]));
    return thisYear && thisYear >= today ? thisYear : build(year + 1, Number(slash[2]), Number(slash[1]));
  }
  const dayOnly = c.take(words(`(?:para\\s+el|antes\\s+del?|hasta\\s+el|el)\\s+(?:dia\\s+)?(\\d{1,2})`), "when");
  if (dayOnly) return upcomingDay(Number(dayOnly[1]));
  return null;
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A member's id, null for «sin asignar» / «quien pueda» / «cualquiera», undefined if nobody is named. */
function parsePerson(c: Cursor, members: ParseMember[], me: string): string | null | undefined {
  const candidates = members
    .flatMap((m) => {
      // Names go into a regex: «Pepe :)» must not break quick add for the whole group.
      const full = escapeRegex(fold(m.name).trim()).replace(/\s+/g, "\\s+");
      const first = escapeRegex(fold(m.name).trim().split(/\s+/)[0]!);
      return full === first ? [{ id: m.id, name: full }] : [{ id: m.id, name: full }, { id: m.id, name: first }];
    })
    .filter((x) => x.name.length > 0)
    .sort((a, b) => b.name.length - a.name.length);

  // The first person mentioned wins («Marcos y Lucía…» → Marcos); on a tie, the longer name.
  let best: { id: string; re: RegExp; index: number } | null = null;
  for (const candidate of candidates) {
    const re = words(`((?:(?:para|que|a)\\s+)?)(${candidate.name})`);
    const index = c.folded.search(re);
    if (index >= 0 && (!best || index < best.index)) best = { id: candidate.id, re, index };
  }
  if (best) {
    const m = c.take(best.re);
    if (m) {
      // Highlight only the name, not «que»/«para».
      const start = m.index + m[1]!.length;
      c.mark(start, start + m[2]!.length, "person");
      return best.id;
    }
  }
  if (c.take(words(`para\\s+mi|me\\s+toca|yo`), "person")) return me;
  if (c.take(words(`sin\\s+asignar|(?:para\\s+)?quien\\s+pueda|(?:para\\s+)?cualquiera`), "person")) return null;
  return undefined;
}

const LEADING = new RegExp(
  `^(?:\\s+|[,.;:]|y\\s|e\\s|que\\s|hay\\s+que\\s|tengo\\s+que\\s|tienes\\s+que\\s|tiene\\s+que\\s|tenemos\\s+que\\s|tienen\\s+que\\s|acuerdate\\s+de\\s|no\\s+olvides?\\s+|recordar\\s|recuerda\\s|para\\s|a\\s)`,
);
const TRAILING = /(?:\s+|[,.;:]|\s(?:y|e|que|para|a|el|la|los|las|de|del|con|por|antes))$/;

/** Removes connectors and fillers left at the edges after taking out the recognized parts. */
function cleanTitle(text: string): string {
  let t = text.replace(/\s+/g, " ");
  for (let changed = true; changed; ) {
    changed = false;
    const lead = LEADING.exec(fold(t));
    if (lead) {
      t = t.slice(lead[0].length);
      changed = true;
    }
    const trail = TRAILING.exec(fold(t));
    if (trail) {
      t = t.slice(0, t.length - trail[0].length);
      changed = true;
    }
  }
  return t.trim();
}

/** «compre pan» → «comprar pan»: only for voice-style phrases that start with «que». */
function subjunctiveToInfinitive(title: string): string {
  const [first = "", ...rest] = title.split(" ");
  const f = fold(first);
  let verb = SUBJUNCTIVE[f];
  if (!verb && f.length >= 4) {
    if (/en$/.test(f)) verb = f.replace(/en$/, "ar");
    else if (/e$/.test(f)) verb = f.replace(/e$/, "ar");
  }
  return verb ? [verb, ...rest].join(" ") : title;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Turns a quick-add phrase into a task: «Patricia comprar pan y fruta mañana 19h»
 * → person Patricia, tomorrow 19:00, category Compra, title «Comprar pan y fruta».
 * Pure and deterministic (no AI). The UI shows the result as editable chips.
 */
export function parseQuickAdd(text: string, ctx: ParseContext): ParsedTask {
  const tz = ctx.tz ?? TIME_ZONE;
  const c = new Cursor(text);
  const voiceStyle = /^\s*(?:y\s+)?que\s/.test(c.folded);

  const remind = parseRemind(c);
  // Before the time: «3 puntos» is not «a las 3».
  const points = parsePoints(c);
  const repeat = parseRepeat(c);
  const { time, period, today: saidToday } = parseTime(c);
  const today = localDate(ctx.now, 0, tz);
  const todayIso = Number(formatInTimeZone(ctx.now, tz, "i"));
  let date = parseDate(c, today, todayIso);
  const person = parsePerson(c, ctx.members, ctx.me);

  if (!date && saidToday) date = today;
  if (!date && repeat?.weekday) date = nextWeekday(today, todayIso, repeat.weekday, true);

  let dueAt: string | null = null;
  let allDay = false;
  const hour = time ? to24h(time.hour, time.period ?? period) : period ? PERIOD_DEFAULT_HOUR[period] : null;
  if (hour !== null) {
    const hhmm = `${String(hour).padStart(2, "0")}:${String(time?.minute ?? 0).padStart(2, "0")}`;
    dueAt = fromLocalInputs(date ?? today, hhmm, tz);
    // Only a time, already past today: tomorrow.
    if (!date && new Date(dueAt).getTime() <= ctx.now.getTime()) dueAt = fromLocalInputs(plusDays(today, 1), hhmm, tz);
  } else if (date) {
    dueAt = fromLocalInputs(date, null, tz);
    allDay = true;
  }

  let title = cleanTitle(c.rest());
  if (voiceStyle) title = subjunctiveToInfinitive(title);
  title = capitalize(title);

  return {
    title,
    assigneeId: person === undefined ? ctx.me : person,
    dueAt,
    allDay,
    categoryId: guessCategory(title, ctx.categories, ctx.history ?? []),
    remindMinutes: remind ?? (dueAt && !allDay ? (ctx.defaultRemindMinutes ?? null) : null),
    repeatRule: repeat?.rule ?? null,
    points: points ?? 1,
    spans: c.spans.sort((a, b) => a.start - b.start),
  };
}
