ALTER TABLE public.set_logs
  ADD CONSTRAINT set_logs_session_exercise_set_key UNIQUE (session_id, exercise_id, set_number);