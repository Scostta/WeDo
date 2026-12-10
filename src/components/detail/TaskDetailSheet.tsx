"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Toast, useFlash } from "@/components/Toast";
import { useOptimistic, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Check, ChevronRight, FolderInput, Plus, SendHorizontal, Trash2, X } from "lucide-react";
import {
  addComment,
  addStep,
  deleteStep,
  deleteTask,
  setStepDone,
  setTaskDone,
  updateTask,
  type ActionResult,
  type TaskPatch,
} from "@/app/actions/tasks";
import { Avatar, UNASSIGNED_LABEL } from "@/components/Avatar";
import { CategoryPill } from "@/components/CategoryPill";
import { Sheet } from "@/components/Sheet";
import { focusRing, inputBase, sheetLabelClass } from "@/components/ui";
import type { BoardCategory } from "@/lib/board";
import { formatWhen, isOverdue } from "@/lib/dates";
import type { Member } from "@/lib/groups";
import { useRealtimeRefresh } from "@/lib/realtime";
import type { RepeatRule } from "@/lib/recurrence";
import type { TaskDetail } from "@/lib/tasks";
import { assigneeOptions, CategoryPickerSheet, OptionsSheet, REMIND_OPTIONS, remindLabel, REPEAT_LABEL, WhenSheet } from "./pickers";
import { PointsStar } from "@/components/Points";
import { completedToast, POINTS, POINTS_NAME, pointsLabel, type Points } from "@/lib/points";
import { Burst } from "@/components/Celebration";

type Picker = "assignee" | "when" | "category" | "repeat" | "remind" | null;

const card = "rounded-card border border-border bg-surface";

function Row({
  label,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  /** A done task keeps its assignee: the row shows it but can't be changed. */
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-describedby={disabled ? "done-locked" : undefined}
      className={`flex min-h-[52px] w-full items-center gap-3 border-divider px-3.5 text-left not-first:border-t disabled:cursor-not-allowed ${focusRing}`}
    >
      <span className="w-24 shrink-0 text-[13px] text-ink-2">{label}</span>
      <span className={`flex min-w-0 flex-1 items-center gap-2 text-[15px] text-ink ${disabled ? "opacity-60" : ""}`}>{children}</span>
      {disabled ? null : <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-3" />}
    </button>
  );
}

/** «Puntos»: 1 / 3 / 5 (not while the task is done: its points are already given). */
function PointsRow({ value, disabled, onPick }: { value: number; disabled: boolean; onPick: (p: Points) => void }) {
  return (
    <div role="group" aria-labelledby="points-label" className="flex min-h-[52px] items-center gap-3 border-t border-divider px-3.5 py-1.5">
      <span id="points-label" className="w-24 shrink-0 text-[13px] text-ink-2">
        Puntos
      </span>
      <div className="grid flex-1 grid-cols-3 gap-2">
        {POINTS.map((p) => {
          const on = p === value;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              aria-label={`${POINTS_NAME[p]}: ${pointsLabel(p)}`}
              aria-describedby={disabled ? "done-locked" : undefined}
              disabled={disabled}
              onClick={() => onPick(p)}
              className={`flex h-11 items-center justify-center gap-1 rounded-xl border text-[15px] font-bold disabled:cursor-not-allowed disabled:opacity-60 ${
                on ? "border-cat-amber-fg bg-cat-amber-bg text-cat-amber-fg" : "border-border bg-surface text-ink"
              } ${focusRing}`}
            >
              <PointsStar size={14} />
              {p}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Task detail as a tall sheet over the list: every field, steps, comments,
 * «Mover a…» (accessible alternative to dragging) and delete. Opened with
 * `?tarea=<id>`; closing removes the parameter.
 */
export function TaskDetailSheet({
  detail,
  categories,
  members,
  me,
  nowIso,
  confirmPoints = false,
}: {
  detail: TaskDetail;
  categories: BoardCategory[];
  members: Member[];
  me: string;
  nowIso: string;
  /** The group confirms tasks before giving points: «+N … cuando alguien lo confirme». */
  confirmPoints?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const [deleting, startDeleting] = useTransition();
  const [picker, setPicker] = useState<Picker>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [created, setCreated] = useState<BoardCategory[]>([]);
  const [error, setError] = useFlash();
  const [earned, setEarned] = useFlash(2500);
  const [celebrating, setCelebrating] = useState(false);
  const [task, apply] = useOptimistic(detail, (state: TaskDetail, patch: Partial<TaskDetail>) => ({ ...state, ...patch }));
  const now = new Date(nowIso);

  useRealtimeRefresh(`task:${detail.id}`, [
    { collection: "task_steps", filter: `task = "${detail.id}"` },
    { collection: "task_comments", filter: `task = "${detail.id}"` },
  ]);


  function close() {
    const params = new URLSearchParams(searchParams);
    params.delete("tarea");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function run(patch: Partial<TaskDetail>, action: () => Promise<ActionResult>, onError?: () => void) {
    startTransition(async () => {
      apply(patch);
      const result = await action().catch(() => ({ error: "No se ha podido guardar. Vuelve a probar." }));
      if (result.error) {
        setError(result.error);
        onError?.();
      }
    });
  }

  /** A step or comment that couldn't be saved goes back into its field, so it isn't lost. */
  const restore = (form: HTMLFormElement, field: string, text: string) => () => {
    const input = form.elements.namedItem(field);
    if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) {
      if (!input.value) input.value = text;
    }
  };

  const save = (patch: Partial<TaskDetail>, server: TaskPatch) => run(patch, () => updateTask(task.id, server));

  const assignee = task.assigneeId ? (members.find((m) => m.userId === task.assigneeId)?.displayName ?? "Alguien") : null;
  // Categories created from «Mover a…» show up before the screen refreshes.
  const allCategories = [...categories, ...created.filter((c) => !categories.some((x) => x.id === c.id))];
  const category = allCategories.find((c) => c.id === task.categoryId) ?? null;
  const done = Boolean(task.doneAt);
  const late = isOverdue(task, now);
  const when = task.dueAt ? formatWhen(task.dueAt, task.allDay, now, { separator: " · " }) : null;
  const name = (userId: string) => members.find((m) => m.userId === userId)?.displayName ?? "Alguien";
  const photo = (userId: string | null) => members.find((m) => m.userId === userId)?.photo ?? null;

  function submitStep(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get("step") ?? "").trim();
    if (!text) return;
    form.reset();
    run(
      { steps: [...task.steps, { id: `new-${Date.now()}`, text, done: false }] },
      () => addStep(task.id, text),
      restore(form, "step", text),
    );
  }

  function submitComment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = String(new FormData(form).get("comment") ?? "").trim();
    if (!body) return;
    form.reset();
    run(
      { comments: [...task.comments, { id: `new-${Date.now()}`, userId: me, body, createdAt: new Date().toISOString() }] },
      () => addComment(task.id, body),
      restore(form, "comment", body),
    );
  }

  const stepsDone = task.steps.filter((s) => s.done).length;

  const header = (
    <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-1">
      <button
        type="button"
        onClick={close}
        aria-label="Cerrar"
        className={`grid size-11 place-items-center rounded-full bg-segment text-ink ${focusRing}`}
      >
        <X aria-hidden size={20} strokeWidth={2} />
      </button>
      <button
        type="button"
        aria-pressed={done}
        onClick={() => {
          if (!done) {
            // Nobody's task: it becomes mine (pb_hooks), and so do its points.
            const taker = task.assigneeId ?? me;
            setEarned(completedToast(task.points, taker, me, name(taker), confirmPoints));
            if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
              navigator.vibrate?.(12);
              setCelebrating(true);
              setTimeout(() => setCelebrating(false), 900);
            }
          }
          run(
            done ? { doneAt: null } : { doneAt: new Date().toISOString(), assigneeId: task.assigneeId ?? me },
            () => setTaskDone(task.id, !done),
          );
        }}
        className={`flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors duration-200 ${
          done ? "border-primary bg-primary text-white" : "border-border bg-surface text-ink"
        } ${celebrating ? "wd-pop" : ""} ${focusRing}`}
      >
        <span className="relative grid place-items-center">
          <Check aria-hidden size={16} strokeWidth={2.5} />
          {celebrating ? <Burst color={category?.color ?? null} /> : null}
        </span>
        {done ? "Hecha" : "Marcar como hecha"}
      </button>
    </div>
  );

  return (
    <Sheet title={task.title} header={header} tall onClose={close}>
      <div className="flex flex-col gap-5 pt-2 pb-6">
        <div className="flex flex-col gap-1">
          <label>
            <span className="sr-only">Título de la tarea</span>
            <textarea
              key={detail.title}
              defaultValue={detail.title}
              rows={Math.min(4, Math.max(1, Math.ceil(detail.title.length / 24)))}
              maxLength={200}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              onBlur={(e) => {
                const title = e.currentTarget.value.trim();
                if (!title) e.currentTarget.value = task.title;
                else if (title !== task.title) save({ title }, { title });
              }}
              className="min-h-11 w-full resize-none rounded-lg bg-transparent [field-sizing:content] text-2xl leading-tight font-bold text-ink focus:outline-2 focus:outline-primary-tint"
            />
          </label>
          {late && when ? <p className="text-sm font-semibold text-danger">Vencida · {when}</p> : null}
        </div>

        <div className={card}>
          <Row label="Asignada a" disabled={done} onClick={() => setPicker("assignee")}>
            <Avatar name={assignee} photo={photo(task.assigneeId)} size={30} />
            <span className="truncate">{assignee ?? UNASSIGNED_LABEL}</span>
          </Row>
          <Row label="Cuándo" onClick={() => setPicker("when")}>
            <span className={late ? "font-semibold text-danger" : ""}>{when ?? "Sin fecha"}</span>
          </Row>
          <Row label="Categoría" onClick={() => setPicker("category")}>
            <CategoryPill name={category?.name ?? "Sin categoría"} color={category?.color ?? null} size="sm" />
          </Row>
          <PointsRow value={task.points} disabled={done} onPick={(points) => save({ points }, { points })} />
          <Row label="Repetir" onClick={() => setPicker("repeat")}>
            {REPEAT_LABEL[task.repeatRule ?? "none"]}
          </Row>
          <Row label="Aviso" onClick={() => setPicker("remind")}>
            {remindLabel(task.remindMinutes)}
          </Row>
        </div>
        {done ? (
          <p id="done-locked" className="-mt-3 px-1 text-xs text-ink-2">
            Está hecha: para cambiar a quién está asignada o sus puntos, desmárcala.
          </p>
        ) : null}

        <section aria-labelledby="steps-title" className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <h3 id="steps-title" className={sheetLabelClass}>
              PASOS
            </h3>
            <span className="text-xs text-ink-2">
              {task.steps.length ? `${stepsDone} de ${task.steps.length}` : "Sin pasos todavía"}
            </span>
          </div>
          <div className={card}>
            <ul>
              {task.steps.map((s) => {
                // Shown right away, but not editable until saved (it has no real id yet).
                const saving = s.id.startsWith("new-");
                return (
                <li key={s.id} className={`flex items-center gap-1 border-divider pr-1 pl-1 not-first:border-t ${saving ? "opacity-60" : ""}`}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={s.done}
                    aria-label={s.text}
                    disabled={saving}
                    onClick={() =>
                      run({ steps: task.steps.map((x) => (x.id === s.id ? { ...x, done: !s.done } : x)) }, () =>
                        setStepDone(s.id, !s.done),
                      )
                    }
                    className={`grid size-11 shrink-0 place-items-center rounded-lg ${focusRing}`}
                  >
                    <span
                      className={`grid size-5 place-items-center rounded-md border-2 ${
                        s.done ? "border-primary bg-primary text-white" : "border-ink-3"
                      }`}
                    >
                      {s.done ? <Check aria-hidden size={14} strokeWidth={3} /> : null}
                    </span>
                  </button>
                  <span className={`flex-1 text-[15px] ${s.done ? "text-ink-2 line-through" : "text-ink"}`}>{s.text}</span>
                  <button
                    type="button"
                    aria-label={`Borrar paso ${s.text}`}
                    disabled={saving}
                    onClick={() => run({ steps: task.steps.filter((x) => x.id !== s.id) }, () => deleteStep(s.id))}
                    className={`grid size-11 shrink-0 place-items-center rounded-lg text-ink-3 hover:text-danger ${focusRing}`}
                  >
                    <X aria-hidden size={16} strokeWidth={2} />
                  </button>
                </li>
                );
              })}
            </ul>
            <form onSubmit={submitStep} className="flex items-center gap-1 border-divider pr-3.5 pl-1 not-first:border-t">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center text-ink-3">
                <Plus size={18} strokeWidth={2} />
              </span>
              <label className="flex-1">
                <span className="sr-only">Añadir paso</span>
                <input
                  name="step"
                  maxLength={200}
                  placeholder="Añadir paso"
                  enterKeyHint="done"
                  className="h-11 w-full bg-transparent text-base text-ink placeholder:text-ink-2 focus:outline-none"
                />
              </label>
            </form>
          </div>
        </section>

        <section aria-labelledby="comments-title" className="flex flex-col gap-2">
          <h3 id="comments-title" className={`${sheetLabelClass} px-1`}>
            COMENTARIOS
          </h3>
          {task.comments.length ? (
            <ul className="flex flex-col gap-2">
              {task.comments.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  <Avatar name={name(c.userId)} photo={photo(c.userId)} size={30} />
                  <div className={`${card} flex flex-1 flex-col gap-0.5 rounded-xl px-3 py-2`}>
                    <span className="text-xs text-ink-2">
                      <strong className="font-semibold text-ink">{name(c.userId)}</strong> ·{" "}
                      {formatWhen(c.createdAt, false, now)}
                    </span>
                    <span className="text-[15px] whitespace-pre-wrap text-ink">{c.body}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <form onSubmit={submitComment} className="flex items-center gap-2">
            <label className="flex-1">
              <span className="sr-only">Escribir un comentario</span>
              <input
                name="comment"
                maxLength={2000}
                placeholder="Escribe un comentario…"
                enterKeyHint="send"
                className={`${inputBase} h-11 bg-surface text-base`}
              />
            </label>
            <button
              type="submit"
              aria-label="Enviar comentario"
              className={`grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white hover:bg-primary-strong ${focusRing}`}
            >
              <SendHorizontal aria-hidden size={18} strokeWidth={2} />
            </button>
          </form>
        </section>

        {confirmDelete ? (
          <div role="alertdialog" aria-labelledby="delete-q" className={`${card} flex flex-col gap-3 border-danger/30 p-4`}>
            <p id="delete-q" className="text-[15px] font-semibold text-ink">
              ¿Borrar «{task.title}»? No se puede deshacer.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmDelete(false)}
                className={`flex h-11 flex-1 items-center justify-center rounded-xl border border-border bg-surface text-sm font-semibold ${focusRing}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() =>
                  startDeleting(async () => {
                    const result = await deleteTask(task.id);
                    if (result.error) setError(result.error);
                    else close();
                  })
                }
                className={`flex h-11 flex-1 items-center justify-center rounded-xl bg-danger text-sm font-semibold text-white disabled:opacity-60 ${focusRing}`}
              >
                {deleting ? "Borrando…" : "Sí, borrar"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPicker("category")}
              className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-surface text-[15px] font-semibold text-ink ${focusRing}`}
            >
              <FolderInput aria-hidden size={18} strokeWidth={2} />
              Mover a…
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-danger/30 bg-surface text-[15px] font-semibold text-danger hover:bg-danger-bg ${focusRing}`}
            >
              <Trash2 aria-hidden size={18} strokeWidth={2} />
              Borrar
            </button>
          </div>
        )}
      </div>
      <Toast message={error} aboveNav={false} />
      <Toast message={earned} icon={<PointsStar size={16} />} aboveNav={false} />

      {picker === "assignee" ? (
        <OptionsSheet
          title="Asignada a"
          value={task.assigneeId}
          options={assigneeOptions(members)}
          onPick={(assigneeId) => save({ assigneeId }, { assigneeId })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "category" ? (
        <CategoryPickerSheet
          title="Mover a…"
          categories={allCategories}
          value={task.categoryId}
          onPick={(categoryId) => save({ categoryId }, { categoryId })}
          onCreated={(c) => setCreated((prev) => [...prev, c])}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "repeat" ? (
        <OptionsSheet<RepeatRule | null>
          title="Repetir"
          value={task.repeatRule}
          options={([null, "daily", "weekly", "monthly"] as const).map((r) => ({ value: r, label: REPEAT_LABEL[r ?? "none"] }))}
          onPick={(repeatRule) => save({ repeatRule }, { repeatRule })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "remind" ? (
        <OptionsSheet<number | null>
          title="Aviso"
          value={task.remindMinutes}
          options={REMIND_OPTIONS.map((m) => ({ value: m, label: remindLabel(m) }))}
          onPick={(remindMinutes) => save({ remindMinutes }, { remindMinutes })}
          onClose={() => setPicker(null)}
        />
      ) : null}
      {picker === "when" ? (
        <WhenSheet
          dueAt={task.dueAt}
          allDay={task.allDay}
          now={now}
          onSave={(v) => save(v, v)}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </Sheet>
  );
}
