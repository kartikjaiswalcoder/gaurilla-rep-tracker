CREATE TABLE public.splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  working_days integer NOT NULL DEFAULT 6 CHECK (working_days BETWEEN 1 AND 7),
  loop boolean NOT NULL DEFAULT false,
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  training_days smallint[] NOT NULL DEFAULT '{0,1,2,3,4,5}',
  share_code text
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.splits TO authenticated;
GRANT ALL ON public.splits TO service_role;
ALTER TABLE public.splits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own splits" ON public.splits FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
COMMENT ON COLUMN public.splits.working_days IS 'DEPRECATED: replaced by training_days';
CREATE TABLE public.workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  split_id uuid NOT NULL REFERENCES public.splits(id) ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workouts TO authenticated;
GRANT ALL ON public.workouts TO service_role;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own workouts" ON public.workouts FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TABLE public.exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  workout_id uuid NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  sets integer NOT NULL DEFAULT 3 CHECK (sets BETWEEN 1 AND 20),
  rep_range text NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exercises TO authenticated;
GRANT ALL ON public.exercises TO service_role;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own exercises" ON public.exercises FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TABLE public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  split_id uuid NOT NULL REFERENCES public.splits(id) ON DELETE CASCADE,
  workout_id uuid NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  done_exercise_ids uuid[] NOT NULL DEFAULT '{}'
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sessions TO authenticated;
GRANT ALL ON public.sessions TO service_role;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own sessions" ON public.sessions FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TABLE public.set_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  set_number integer NOT NULL,
  weight numeric,
  reps integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, exercise_id, set_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.set_logs TO authenticated;
GRANT ALL ON public.set_logs TO service_role;
ALTER TABLE public.set_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own set logs" ON public.set_logs FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX splits_user_id_idx ON public.splits (user_id);
CREATE INDEX workouts_split_id_idx ON public.workouts (split_id);
CREATE INDEX workouts_user_id_idx ON public.workouts (user_id);
CREATE INDEX exercises_workout_id_idx ON public.exercises (workout_id);
CREATE INDEX exercises_user_id_idx ON public.exercises (user_id);
CREATE INDEX sessions_split_id_idx ON public.sessions (split_id);
CREATE INDEX sessions_workout_id_idx ON public.sessions (workout_id);
CREATE INDEX sessions_user_id_idx ON public.sessions (user_id);
CREATE INDEX set_logs_session_id_idx ON public.set_logs (session_id);
CREATE INDEX set_logs_exercise_id_idx ON public.set_logs (exercise_id);
CREATE INDEX set_logs_user_id_idx ON public.set_logs (user_id);
CREATE UNIQUE INDEX splits_share_code_key ON public.splits (share_code);
CREATE OR REPLACE FUNCTION public.share_split(_split_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  _code text;
  _bytes bytea;
BEGIN
  SELECT s.share_code INTO _code FROM public.splits s WHERE s.id = _split_id AND s.user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Split not found'; END IF;
  IF _code IS NOT NULL THEN RETURN _code; END IF;
  LOOP
    _bytes := uuid_send(gen_random_uuid());
    _code := '';
    FOR i IN 0..5 LOOP
      _code := _code || substr(_alphabet, get_byte(_bytes, i) % 32 + 1, 1);
    END LOOP;
    BEGIN
      UPDATE public.splits SET share_code = _code WHERE id = _split_id AND user_id = auth.uid();
      EXIT;
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
  END LOOP;
  RETURN _code;
END;
$$;
CREATE OR REPLACE FUNCTION public.import_split(_code text, _start_date date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _src public.splits%ROWTYPE;
  _new uuid;
  _w record;
  _nw uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO _src FROM public.splits s WHERE s.share_code = upper(btrim(_code));
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO public.splits (user_id, name, working_days, "loop", training_days, start_date)
  VALUES (auth.uid(), _src.name, _src.working_days, _src."loop", _src.training_days, COALESCE(_start_date, CURRENT_DATE)) RETURNING id INTO _new;
  FOR _w IN SELECT w.id, w.name, w.position FROM public.workouts w WHERE w.split_id = _src.id ORDER BY w.position LOOP
    INSERT INTO public.workouts (user_id, split_id, name, position) VALUES (auth.uid(), _new, _w.name, _w.position) RETURNING id INTO _nw;
    INSERT INTO public.exercises (user_id, workout_id, name, sets, rep_range, position)
    SELECT auth.uid(), _nw, e.name, e.sets, e.rep_range, e.position FROM public.exercises e WHERE e.workout_id = _w.id;
  END LOOP;
  RETURN _new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.share_split(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.import_split(text, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.share_split(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.import_split(text, date) TO authenticated, service_role;