-- Realtime for the task detail sheet: steps and comments of the open task.
alter publication supabase_realtime add table tareas.task_steps, tareas.task_comments;
