-- Realtime for the task list: clients refetch when tasks or categories change.
-- RLS still applies to what each subscriber receives.
alter publication supabase_realtime add table tareas.tasks, tareas.categories;
