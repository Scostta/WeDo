"use client";

import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { Bell, CalendarDays, Info, Mic, Repeat, SquareCheckBig, X } from "lucide-react";
import { createTask, loadQuickAdd, type QuickAddContext } from "@/app/actions/quick-add";
import { Avatar, UNASSIGNED_LABEL } from "@/components/Avatar";
import { CategoryPill } from "@/components/CategoryPill";
import {
  assigneeOptions,
  CategoryPickerSheet,
  OptionsSheet,
  REMIND_OPTIONS,
  remindLabel,
  REPEAT_LABEL,
  WhenSheet,
} from "@/components/detail/pickers";
import { Sheet } from "@/components/Sheet";
import { focusRing, primaryButtonBase, secondaryButtonClass, sheetLabelClass } from "@/components/ui";
import { CATEGORY_DOT } from "@/lib/colors";
import { formatWhen } from "@/lib/dates";
import { parseQuickAdd, type ParsedTask, type Span } from "@/lib/parse";
import type { RepeatRule } from "@/lib/recurrence";
import { useSpeech } from "@/lib/speech";
import { useGroupId } from "@/lib/use-group";
import { PointsStar } from "@/components/Points";
import { POINTS, POINTS_NAME, pointsLabel, type Points } from "@/lib/points";

type Fields = Omit<ParsedTask, "title" | "spans">;
type Picker = "person" | "when" | "category" | "remind" | "repeat" | "points" | null;

/** A tappable «understood» chip. Empty ones have a dashed border. */
function Chip({ label, empty, onClick, children }: { label: string; empty?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`flex h-11 items-center rounded-full ${focusRing}`}>
      <span
        className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium ${
          empty ? "border border-dashed border-ink-3/60 text-ink-2" : "border border-border bg-surface text-ink"
        }`}
      >
        {children}
      </span>
    </button>
  );
}

/** The dictated text with what was understood in bold. */
function Highlighted({ text, spans }: { text: string; spans: Span[] }) {
  const parts: ReactNode[] = [];
  let at = 0;
  for (const s of spans) {
    if (s.start < at) continue;
    if (s.start > at) parts.push(text.slice(at, s.start));
    parts.push(
      <strong key={s.start} className={s.kind === "person" ? "font-bold text-ink" : "font-bold text-primary"}>
        {text.slice(s.start, s.end)}
      </strong>,
    );
    at = s.end;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

/**
 * Sheet of the «+» button: type (or dictate) a phrase, see what was understood
 * as editable chips, and create the task only when confirmed.
 * `voice`: opened by a long press; `holding`: the finger is still on «+».
 */
export function QuickAddSheet({ voice, holding, onClose }: { voice: boolean; holding: boolean; onClose: () => void }) {
  const groupId = useGroupId();
  const [ctx, setCtx] = useState<QuickAddContext | null>(null);
  const [text, setText] = useState("");
  const [overrides, setOverrides] = useState<Partial<Fields>>({});
  const [picker, setPicker] = useState<Picker>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const speech = useSpeech();
  const [mode, setMode] = useState<"text" | "voice">(voice ? "voice" : "text");
  const inVoice = mode === "voice" && speech.supported;

  useEffect(() => {
    let alive = true;
    loadQuickAdd(groupId)
      .then((c) => alive && setCtx(c))
      .catch(() => alive && setError("No se han podido cargar los datos del grupo."));
    return () => {
      alive = false;
    };
  }, [groupId]);

  // Opened by a long press: listen while the finger is down.
  const { start, stop } = speech;
  useEffect(() => {
    if (voice) start(true);
  }, [voice, start]);
  useEffect(() => {
    if (!holding) stop();
  }, [holding, stop]);

  const source = inVoice ? speech.transcript : text;
  const parsed = useMemo(() => {
    if (!ctx) return null;
    return parseQuickAdd(source, {
      now: new Date(),
      me: ctx.me,
      members: ctx.members.map((m) => ({ id: m.userId, name: m.displayName })),
      categories: ctx.categories,
      history: ctx.history,
      defaultRemindMinutes: ctx.defaultRemindMinutes,
    });
  }, [source, ctx]);

  const fields: Fields | null = parsed ? { ...parsed, ...overrides } : null;
  const person = fields?.assigneeId ? (ctx?.members.find((m) => m.userId === fields.assigneeId)?.displayName ?? "Alguien") : null;
  const personPhoto = ctx?.members.find((m) => m.userId === fields?.assigneeId)?.photo ?? null;
  const category = ctx?.categories.find((c) => c.id === fields?.categoryId) ?? null;
  const when = fields?.dueAt ? formatWhen(fields.dueAt, fields.allDay, new Date(), { separator: " · " }) : null;
  const set = (patch: Partial<Fields>) => setOverrides({ ...overrides, ...patch });
  const canCreate = Boolean(parsed?.title) && !speech.listening && !saving;

  function create() {
    if (!parsed || !fields) return;
    setError(null);
    startSaving(async () => {
      const result = await createTask(groupId, {
        title: parsed.title,
        assigneeId: fields.assigneeId,
        categoryId: fields.categoryId,
        dueAt: fields.dueAt,
        allDay: fields.allDay,
        repeatRule: fields.repeatRule,
        remindMinutes: fields.remindMinutes,
        points: fields.points,
      });
      if (result.error) setError(result.error);
      else onClose();
    });
  }

  const close = (
    <button
      type="button"
      onClick={onClose}
      aria-label="Cerrar"
      className={`grid size-11 place-items-center rounded-full bg-segment text-ink ${focusRing}`}
    >
      <X aria-hidden size={20} strokeWidth={2} />
    </button>
  );

  const createButton = (
    <button
      type="button"
      onClick={create}
      disabled={!canCreate}
      className={`${primaryButtonBase} h-12 flex-[1.6] text-[15px] disabled:bg-primary-tint disabled:text-primary-strong disabled:opacity-100`}
    >
      {saving ? "Creando…" : "Crear tarea"}
    </button>
  );

  const understood = fields && source.trim();

  return (
    <Sheet
      title="Nueva tarea"
      action={close}
      onClose={onClose}
      footer={
        inVoice ? (
          <>
            <button
              type="button"
              onClick={() => {
                stop();
                setText(speech.transcript);
                setMode("text");
              }}
              className={`${secondaryButtonClass} flex-1`}
            >
              Escribir
            </button>
            {createButton}
          </>
        ) : (
          createButton
        )
      }
    >
      {inVoice ? (
        <div className="flex flex-col items-center gap-3 pt-2 pb-1">
          <button
            type="button"
            onClick={() => (speech.listening ? stop() : start(false))}
            aria-label={speech.listening ? "Terminar de dictar" : "Volver a dictar"}
            className={`grid size-24 place-items-center rounded-full bg-primary-tint ${focusRing}`}
          >
            <span className="grid size-[72px] place-items-center rounded-full bg-primary text-white">
              <Mic aria-hidden size={30} strokeWidth={2} />
            </span>
          </button>
          {speech.listening ? (
            <div aria-hidden className="flex h-7 items-center gap-1">
              {[0.6, 1, 0.75, 0.9, 0.5, 1, 0.7, 0.85, 0.55].map((h, i) => (
                <span
                  key={i}
                  className="w-1 rounded-full bg-primary motion-safe:animate-[wave_0.9s_ease-in-out_infinite]"
                  style={{ height: `${h * 28}px`, animationDelay: `${i * 0.09}s` }}
                />
              ))}
            </div>
          ) : null}
          <p role="status" className="text-[13px] text-ink-2">
            {speech.listening
              ? holding
                ? "Escuchando… suelta para terminar"
                : "Escuchando… toca para terminar"
              : speech.transcript
                ? "Toca el micro para volver a dictar"
                : "Toca el micro y di la tarea"}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-start gap-2 rounded-2xl border-2 border-primary bg-surface py-2 pr-2 pl-4">
            <label className="flex-1">
              <span className="sr-only">Qué hay que hacer</span>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
                data-autofocus
                placeholder="¿Qué hay que hacer?"
                enterKeyHint="done"
                className="w-full resize-none bg-transparent py-1.5 text-base text-ink placeholder:text-ink-2 focus:outline-none"
              />
            </label>
            {speech.supported ? (
              <button
                type="button"
                onClick={() => {
                  setMode("voice");
                  start(false);
                }}
                aria-label="Dictar por voz"
                className={`grid size-11 shrink-0 place-items-center rounded-xl bg-primary-tint text-primary ${focusRing}`}
              >
                <Mic aria-hidden size={20} strokeWidth={2} />
              </button>
            ) : null}
          </div>
          {speech.failed ? (
            <p className="text-[13px] text-ink-2">El dictado no funciona aquí. Escríbelo.</p>
          ) : null}
        </div>
      )}

      {inVoice && speech.transcript ? (
        <p className="mt-3 rounded-2xl bg-primary-tint-soft p-4 text-[17px] leading-snug font-medium text-ink">
          “{parsed ? <Highlighted text={speech.transcript} spans={parsed.spans} /> : speech.transcript}”
        </p>
      ) : null}

      {understood && fields && ctx ? (
        <section aria-labelledby="understood" className="mt-4 flex flex-col gap-2">
          <h3 id="understood" className={sheetLabelClass}>
            {inVoice ? "HE ENTENDIDO" : "HE ENTENDIDO · TOCA PARA CAMBIAR"}
          </h3>
          {inVoice ? (
            <ul className="rounded-card border border-border bg-surface">
              {(
                [
                  [<SquareCheckBig key="i" aria-hidden size={18} />, parsed?.title || "Sin título", null],
                  [<Avatar key="i" name={person} photo={personPhoto} size={30} />, person ?? UNASSIGNED_LABEL, "person"],
                  [<CalendarDays key="i" aria-hidden size={18} />, when ?? "Sin fecha", "when"],
                  [
                    <span key="i" aria-hidden className={`size-2.5 rounded-full ${category ? CATEGORY_DOT[category.color] : "bg-ink-3"}`} />,
                    <CategoryPill key="p" name={category?.name ?? "Sin categoría"} color={category?.color ?? null} size="sm" />,
                    "category",
                  ],
                  [<Bell key="i" aria-hidden size={18} />, fields.remindMinutes === null ? "Sin aviso" : `Aviso ${remindLabel(fields.remindMinutes)}`, "remind"],
                  [<Repeat key="i" aria-hidden size={18} />, REPEAT_LABEL[fields.repeatRule ?? "none"], "repeat"],
                  [<PointsStar key="i" size={18} />, pointsLabel(fields.points), "points"],
                ] as [ReactNode, ReactNode, Picker][]
              ).map(([icon, value, target], i) => (
                <li key={i} className="border-divider not-first:border-t">
                  {target ? (
                    <button
                      type="button"
                      onClick={() => setPicker(target)}
                      className={`flex min-h-12 w-full items-center gap-3 px-3.5 text-left text-[15px] ${focusRing}`}
                    >
                      <span className="grid w-[30px] shrink-0 place-items-center text-ink-2">{icon}</span>
                      <span className="flex-1">{value}</span>
                      <span className="text-[13px] text-ink-2">Cambiar</span>
                    </button>
                  ) : (
                    <div className="flex min-h-12 items-center gap-3 px-3.5 text-[15px] font-medium">
                      <span className="grid w-[30px] shrink-0 place-items-center text-ink-2">{icon}</span>
                      {value}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <>
              <div className="flex flex-wrap gap-x-2">
                <Chip label={`Persona: ${person ?? UNASSIGNED_LABEL}. Cambiar`} onClick={() => setPicker("person")}>
                  <Avatar name={person} photo={personPhoto} size={30} />
                  {person ?? UNASSIGNED_LABEL}
                </Chip>
                <Chip label={`Cuándo: ${when ?? "sin fecha"}. Cambiar`} empty={!when} onClick={() => setPicker("when")}>
                  <CalendarDays aria-hidden size={16} />
                  {when ?? "Cuándo"}
                </Chip>
                <button
                  type="button"
                  onClick={() => setPicker("category")}
                  aria-label={`Categoría: ${category?.name ?? "sin categoría"}. Cambiar`}
                  className={`flex h-11 items-center rounded-full ${focusRing}`}
                >
                  {category ? (
                    <CategoryPill name={category.name} color={category.color} />
                  ) : (
                    <span className="flex h-9 items-center rounded-full border border-dashed border-ink-3/60 px-3 text-sm font-medium text-ink-2">
                      Categoría
                    </span>
                  )}
                </button>
                <Chip
                  label={`Aviso: ${remindLabel(fields.remindMinutes)}. Cambiar`}
                  empty={fields.remindMinutes === null}
                  onClick={() => setPicker("remind")}
                >
                  <Bell aria-hidden size={16} />
                  {fields.remindMinutes === null ? "Aviso" : remindLabel(fields.remindMinutes)}
                </Chip>
                <Chip
                  label={`Repetir: ${REPEAT_LABEL[fields.repeatRule ?? "none"]}. Cambiar`}
                  empty={!fields.repeatRule}
                  onClick={() => setPicker("repeat")}
                >
                  <Repeat aria-hidden size={16} />
                  {fields.repeatRule ? REPEAT_LABEL[fields.repeatRule] : "Repetir"}
                </Chip>
                <button
                  type="button"
                  onClick={() => setPicker("points")}
                  aria-label={`Puntos: ${pointsLabel(fields.points)}. Cambiar`}
                  className={`flex h-11 items-center rounded-full ${focusRing}`}
                >
                  <span className="flex h-9 items-center gap-1.5 rounded-full bg-cat-amber-bg px-3 text-sm font-semibold text-cat-amber-fg">
                    <PointsStar size={15} />
                    {pointsLabel(fields.points)}
                  </span>
                </button>
              </div>
              <p className="text-[13px] text-ink-2">
                Título: <strong className="font-semibold text-ink">{parsed?.title || "—"}</strong>
              </p>
            </>
          )}
        </section>
      ) : null}

      {!inVoice && speech.supported ? (
        <p className="mt-3 flex items-start gap-2 text-xs text-ink-2">
          <Info aria-hidden size={14} className="mt-px shrink-0" />
          Truco: mantén pulsado el botón + para dictar directamente.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}

      {picker === "person" && ctx && fields ? (
        <OptionsSheet
          title="Asignada a"
          value={fields.assigneeId}
          options={assigneeOptions(ctx.members)}
          onPick={(assigneeId) => set({ assigneeId })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "category" && ctx && fields ? (
        <CategoryPickerSheet
          title="Categoría"
          categories={ctx.categories}
          value={fields.categoryId}
          onPick={(categoryId) => set({ categoryId })}
          onCreated={(c) =>
            setCtx((prev) =>
              prev && !prev.categories.some((x) => x.id === c.id) ? { ...prev, categories: [...prev.categories, c] } : prev,
            )
          }
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "remind" && fields ? (
        <OptionsSheet<number | null>
          title="Aviso"
          value={fields.remindMinutes}
          options={REMIND_OPTIONS.map((m) => ({ value: m, label: remindLabel(m) }))}
          onPick={(remindMinutes) => set({ remindMinutes })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "repeat" && fields ? (
        <OptionsSheet<RepeatRule | null>
          title="Repetir"
          value={fields.repeatRule}
          options={([null, "daily", "weekly", "monthly"] as const).map((r) => ({ value: r, label: REPEAT_LABEL[r ?? "none"] }))}
          onPick={(repeatRule) => set({ repeatRule })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "points" && fields ? (
        <OptionsSheet<Points>
          title="Puntos"
          value={fields.points}
          options={POINTS.map((p) => ({ value: p, label: `${POINTS_NAME[p]} · ${pointsLabel(p)}`, leading: <PointsStar size={18} /> }))}
          onPick={(points) => set({ points })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "when" && fields ? (
        <WhenSheet
          dueAt={fields.dueAt}
          allDay={fields.allDay}
          now={new Date()}
          onSave={(v) => set(v)}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </Sheet>
  );
}
