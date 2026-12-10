import { describe, expect, it } from "vitest";
import { parseQuickAdd, type ParseContext } from "@/lib/parse";

// Thursday 3 December 2026, 12:00 in Madrid (UTC+1).
const NOW = new Date("2026-12-03T11:00:00Z");

const P = "patricia-id";
const M = "marcos-id";
const L = "lucia-id";
const A = "andres-id";

const ctx: ParseContext = {
  now: NOW,
  me: P,
  members: [
    { id: P, name: "Patricia" },
    { id: M, name: "Marcos" },
    { id: L, name: "Lucía" },
    { id: A, name: "Andrés" },
  ],
  categories: [
    { id: "casa", name: "Casa" },
    { id: "compra", name: "Compra" },
    { id: "coche", name: "Coche" },
    { id: "planes", name: "Planes" },
    { id: "papeleo", name: "Papeleo" },
  ],
  history: [
    { title: "Regar las plantas", categoryId: null },
    { title: "Renovar el DNI", categoryId: null },
    { title: "Pagar el IBI", categoryId: "papeleo" },
    { title: "Reservar cena del sábado", categoryId: "planes" },
    { title: "Llevar el coche al taller", categoryId: "coche" },
    { title: "Hacer la compra semanal", categoryId: "compra" },
    { title: "Comprar pan y fruta", categoryId: "compra" },
    { title: "Llamar al fontanero", categoryId: "casa" },
    { title: "Bajar la basura y el reciclaje", categoryId: "casa" },
    { title: "Arreglar la persiana", categoryId: "casa" },
  ],
  defaultRemindMinutes: 30,
};

const parse = (text: string, extra: Partial<ParseContext> = {}) => parseQuickAdd(text, { ...ctx, ...extra });

describe("parseQuickAdd — the design's examples", () => {
  it("«Patricia comprar pan y fruta mañana 19h»", () => {
    expect(parse("Patricia comprar pan y fruta mañana 19h")).toMatchObject({
      title: "Comprar pan y fruta",
      assigneeId: P,
      dueAt: "2026-12-04T18:00:00.000Z",
      allDay: false,
      categoryId: "compra",
      remindMinutes: 30,
      repeatRule: null,
    });
  });

  it("voice: «Que Patricia compre pan y fruta mañana a las siete y que me avise media hora antes»", () => {
    const r = parse("Que Patricia compre pan y fruta mañana a las siete y que me avise media hora antes");
    expect(r).toMatchObject({
      title: "Comprar pan y fruta",
      assigneeId: P,
      dueAt: "2026-12-04T18:00:00.000Z",
      categoryId: "compra",
      remindMinutes: 30,
    });
  });

  it("marks what it understood, highlighting only the name (not «Que»)", () => {
    const text = "Que Patricia compre pan y fruta mañana a las siete y que me avise media hora antes";
    const spans = parse(text).spans.map((s) => [s.kind, text.slice(s.start, s.end)]);
    expect(spans).toEqual([
      ["person", "Patricia"],
      ["when", "mañana"],
      ["when", "a las siete"],
      ["remind", "y que me avise media hora antes"],
    ]);
  });
});

describe("parseQuickAdd — people", () => {
  it("matches names without accents or capitals", () => {
    expect(parse("lucia comprar huevos").assigneeId).toBe(L);
    expect(parse("ANDRES sacar la basura").assigneeId).toBe(A);
  });

  it("«para Lucía: …» assigns to Lucía and cleans the colon", () => {
    expect(parse("para Lucía: recoger el paquete de correos")).toMatchObject({
      assigneeId: L,
      title: "Recoger el paquete de correos",
    });
  });

  it("without a name, the task is mine", () => {
    expect(parse("Poner la lavadora").assigneeId).toBe(P);
  });

  it("with two names, the first one mentioned gets it", () => {
    const r = parse("Marcos y Lucía limpiar el baño el sábado");
    expect(r.assigneeId).toBe(M);
    expect(r.title).toContain("limpiar el baño");
  });

  it("«sin asignar», «quien pueda» or «cualquiera» leave it for nobody", () => {
    expect(parse("Regar las plantas mañana sin asignar")).toMatchObject({
      assigneeId: null,
      title: "Regar las plantas",
      dueAt: "2026-12-03T23:00:00.000Z",
      allDay: true,
    });
    expect(parse("Sacar la basura esta noche, quien pueda")).toMatchObject({ assigneeId: null, title: "Sacar la basura" });
    expect(parse("cualquiera: comprar leche")).toMatchObject({ assigneeId: null, title: "Comprar leche" });
    expect(parse("Que lo haga cualquiera, fregar los platos").assigneeId).toBeNull();
  });

  it("a name wins over «cualquiera»", () => {
    expect(parse("Marcos o cualquiera bajar la basura").assigneeId).toBe(M);
  });

  it("marks «sin asignar» as the person part", () => {
    const text = "Regar las plantas sin asignar";
    const r = parse(text);
    const span = r.spans.find((s) => s.kind === "person")!;
    expect(text.slice(span.start, span.end)).toBe("sin asignar");
  });
});

describe("parseQuickAdd — dates", () => {
  it("«esta noche» is today at 21:00", () => {
    expect(parse("Marcos bajar la basura esta noche")).toMatchObject({
      title: "Bajar la basura",
      assigneeId: M,
      dueAt: "2026-12-03T20:00:00.000Z",
      categoryId: "casa",
    });
  });

  it("a weekday with «por la mañana»", () => {
    expect(parse("Llamar al fontanero el lunes por la mañana")).toMatchObject({
      title: "Llamar al fontanero",
      dueAt: "2026-12-07T08:00:00.000Z",
      categoryId: "casa",
    });
  });

  it("«pasado mañana a las 9»", () => {
    expect(parse("Andrés llevar el coche al taller pasado mañana a las 9")).toMatchObject({
      title: "Llevar el coche al taller",
      assigneeId: A,
      dueAt: "2026-12-05T08:00:00.000Z",
      categoryId: "coche",
    });
  });

  it("a date without time is all day (and has no default reminder)", () => {
    expect(parse("Reservar cena el sábado")).toMatchObject({
      title: "Reservar cena",
      dueAt: "2026-12-04T23:00:00.000Z",
      allDay: true,
      categoryId: "planes",
      remindMinutes: null,
    });
  });

  it("«antes del viernes» and «hay que…»", () => {
    expect(parse("hay que pagar el IBI antes del viernes")).toMatchObject({
      title: "Pagar el IBI",
      dueAt: "2026-12-03T23:00:00.000Z",
      allDay: true,
      categoryId: "papeleo",
    });
  });

  it("naming today's weekday means next week", () => {
    expect(parse("Lavar el coche el jueves")).toMatchObject({
      dueAt: "2026-12-09T23:00:00.000Z",
      categoryId: "coche",
    });
  });

  it("«el próximo martes»", () => {
    expect(parse("Llamar a Hacienda el próximo martes")).toMatchObject({
      title: "Llamar a Hacienda",
      dueAt: "2026-12-07T23:00:00.000Z",
      categoryId: "papeleo",
    });
  });

  it("«dentro de 3 días»", () => {
    expect(parse("Comprar regalo dentro de 3 días").dueAt).toBe("2026-12-05T23:00:00.000Z");
  });

  it("«en 2 días por la tarde»", () => {
    expect(parse("Tender la ropa en 2 días por la tarde")).toMatchObject({
      title: "Tender la ropa",
      dueAt: "2026-12-05T17:00:00.000Z",
      categoryId: "casa",
    });
  });

  it("«el 15 de enero a las 10:30» goes to next year", () => {
    expect(parse("Cita con el dentista el 15 de enero a las 10:30")).toMatchObject({
      title: "Cita con el dentista",
      dueAt: "2027-01-15T09:30:00.000Z",
    });
  });

  it("«el 28/2»", () => {
    expect(parse("Renovar el seguro el 28/2")).toMatchObject({
      title: "Renovar el seguro",
      dueAt: "2027-02-27T23:00:00.000Z",
      categoryId: "papeleo",
    });
  });

  it("«el 1» already passed this month: next month", () => {
    expect(parse("Pagar el alquiler el 1").dueAt).toBe("2026-12-31T23:00:00.000Z");
  });

  it("«hoy a las 20:30» at the start", () => {
    expect(parse("Hoy a las 20:30 cena con los suegros")).toMatchObject({
      title: "Cena con los suegros",
      dueAt: "2026-12-03T19:30:00.000Z",
    });
  });
});

describe("parseQuickAdd — times", () => {
  it("«a las 5 de la tarde»", () => {
    expect(parse("Comprar leche a las 5 de la tarde").dueAt).toBe("2026-12-03T16:00:00.000Z");
  });

  it("an hour from 1 to 7 without part of the day is afternoon", () => {
    expect(parse("Reunión del cole a las 6")).toMatchObject({ dueAt: "2026-12-03T17:00:00.000Z", categoryId: null });
  });

  it("«a las cinco y media»", () => {
    expect(parse("Recoger a los niños a las cinco y media")).toMatchObject({
      title: "Recoger a los niños",
      dueAt: "2026-12-03T16:30:00.000Z",
    });
  });

  it("«a las 8 menos cuarto» is 7:45 (not afternoon: it was said as 8)", () => {
    expect(parse("Despertar a los niños mañana a las 8 menos cuarto de la mañana").dueAt).toBe(
      "2026-12-04T06:45:00.000Z",
    );
  });

  it("a time already past today, without date, is tomorrow", () => {
    expect(parse("Llamar al médico a las 9 de la mañana").dueAt).toBe("2026-12-04T08:00:00.000Z");
  });

  it("«por la noche» alone is today at 21:00", () => {
    expect(parse("Hacer la cena por la noche")).toMatchObject({
      title: "Hacer la cena",
      dueAt: "2026-12-03T20:00:00.000Z",
      // Last use: «Reservar cena del sábado» is in Planes. Editable from the chip.
      categoryId: "planes",
    });
  });

  it("numbers that aren't times stay in the title", () => {
    expect(parse("Comprar 2 litros de leche")).toMatchObject({ title: "Comprar 2 litros de leche", dueAt: null });
  });
});

describe("parseQuickAdd — reminders and repetition", () => {
  it("«avísame una hora antes:» at the start", () => {
    expect(parse("Avísame una hora antes: llamar a la abuela mañana a las 12")).toMatchObject({
      title: "Llamar a la abuela",
      dueAt: "2026-12-04T11:00:00.000Z",
      remindMinutes: 60,
    });
  });

  it("«que me avise a la hora»", () => {
    expect(parse("Bajar la basura y que me avise a la hora")).toMatchObject({ title: "Bajar la basura", remindMinutes: 0 });
  });

  it("«recuérdamelo un día antes»", () => {
    expect(parse("Pagar la luz el viernes, recuérdamelo un día antes").remindMinutes).toBe(1440);
  });

  it("«cada día a las 8» repeats daily, starting tomorrow (8:00 already passed)", () => {
    expect(parse("Sacar al perro cada día a las 8")).toMatchObject({
      title: "Sacar al perro",
      repeatRule: "daily",
      dueAt: "2026-12-04T07:00:00.000Z",
      remindMinutes: 30,
    });
  });

  it("«todos los lunes» repeats weekly from next Monday", () => {
    expect(parse("Regar las plantas todos los lunes")).toMatchObject({
      title: "Regar las plantas",
      repeatRule: "weekly",
      dueAt: "2026-12-06T23:00:00.000Z",
      allDay: true,
    });
  });

  it("«cada mes el 5»", () => {
    expect(parse("Pagar la luz cada mes el 5")).toMatchObject({
      title: "Pagar la luz",
      repeatRule: "monthly",
      dueAt: "2026-12-04T23:00:00.000Z",
      categoryId: "papeleo",
    });
  });
});

describe("parseQuickAdd — categories", () => {
  it("the category's own name in the text wins", () => {
    expect(parse("Lavar el coche").categoryId).toBe("coche");
  });

  it("last use: a word shared with a recent task of the group", () => {
    expect(parse("Bajar la basura").categoryId).toBe("casa");
  });

  it("topic keywords map to the group's matching category", () => {
    expect(parse("Poner la lavadora").categoryId).toBe("casa");
    expect(parse("Comprar pilas").categoryId).toBe("compra");
  });

  it("no category when nothing fits", () => {
    expect(parse("Regar las plantas").categoryId).toBeNull();
  });
});

describe("parseQuickAdd — voice phrasing", () => {
  it("turns the subjunctive into an infinitive: «que Marcos saque la basura»", () => {
    expect(parse("Que Marcos saque la basura")).toMatchObject({ title: "Sacar la basura", assigneeId: M });
  });

  it("irregular verbs: «que Lucía haga los deberes con los niños»", () => {
    expect(parse("Que Lucía haga los deberes con los niños")).toMatchObject({
      title: "Hacer los deberes con los niños",
      assigneeId: L,
    });
  });

  it("doesn't touch words ending in -e when the phrase doesn't start with «que»", () => {
    expect(parse("Llave nueva para el trastero").title).toBe("Llave nueva para el trastero");
  });
});

describe("parseQuickAdd — time zone edges", () => {
  it("just after midnight in Madrid, «mañana» is the day after the new day", () => {
    const r = parse("Comprar pan mañana a las 10", { now: new Date("2026-12-03T23:30:00Z") });
    expect(r.dueAt).toBe("2026-12-05T09:00:00.000Z");
  });

  it("summer time (UTC+2)", () => {
    expect(parse("Comprar pan mañana a las 19h", { now: new Date("2027-07-01T10:00:00Z") }).dueAt).toBe(
      "2027-07-02T17:00:00.000Z",
    );
  });

  it("empty text", () => {
    expect(parse("")).toMatchObject({ title: "", assigneeId: P, dueAt: null, categoryId: null });
  });
});

describe("parseQuickAdd — fixes from the review", () => {
  it("«el lunes 14»: the number is the day, not part of the title", () => {
    expect(parse("Dentista el lunes 14")).toMatchObject({ title: "Dentista", dueAt: "2026-12-13T23:00:00.000Z", allDay: true });
  });

  it("«el lunes 14h» is still a time", () => {
    expect(parse("Dentista el lunes 14h")).toMatchObject({ title: "Dentista", dueAt: "2026-12-07T13:00:00.000Z" });
  });

  it("a member name with regex characters doesn't break it", () => {
    const members = [...ctx.members, { id: "pepe", name: "Pepe :)" }];
    expect(() => parse("Bajar la basura mañana", { members })).not.toThrow();
    expect(parse("Pepe :) bajar la basura", { members })).toMatchObject({ assigneeId: "pepe" });
  });
});

describe("parseQuickAdd — points", () => {
  it("1 by default", () => {
    expect(parse("Comprar pan").points).toBe(1);
  });

  it.each([
    ["Limpiar el horno 3 puntos", 3, "Limpiar el horno"],
    ["Limpiar el horno, 5 puntos", 5, "Limpiar el horno"],
    ["Sacar al perro un punto", 1, "Sacar al perro"],
    ["Pintar la valla vale 5", 5, "Pintar la valla"],
    ["Pintar la valla vale tres puntos", 3, "Pintar la valla"],
    ["Ordenar el trastero tarea grande", 3, "Ordenar el trastero"],
    ["Mudanza del salón, tarea muy grande", 5, "Mudanza del salón"],
  ])("«%s» → %i", (text, points, title) => {
    expect(parse(text)).toMatchObject({ points, title });
  });

  it("together with person, date, time and reminder", () => {
    expect(parse("Marcos limpiar el baño mañana a las 19h 3 puntos avísame media hora antes")).toMatchObject({
      title: "Limpiar el baño",
      assigneeId: M,
      dueAt: "2026-12-04T18:00:00.000Z",
      remindMinutes: 30,
      points: 3,
    });
  });

  it("not points: other numbers, prices, a big cake, a time", () => {
    expect(parse("Comprar 2 puntos de libro")).toMatchObject({ points: 1, title: "Comprar 2 puntos de libro" });
    expect(parse("Comprar la tarta que vale 5 euros")).toMatchObject({ points: 1, title: "Comprar la tarta que vale 5 euros" });
    expect(parse("Encargar una tarta grande")).toMatchObject({ points: 1, title: "Encargar una tarta grande" });
    expect(parse("Llamar a la abuela a las 3")).toMatchObject({ points: 1, title: "Llamar a la abuela" });
  });

  it("marks the points in the text", () => {
    const text = "Limpiar el horno 3 puntos";
    const span = parse(text).spans.find((s) => s.kind === "points")!;
    expect(text.slice(span.start, span.end)).toBe("3 puntos");
  });
});
