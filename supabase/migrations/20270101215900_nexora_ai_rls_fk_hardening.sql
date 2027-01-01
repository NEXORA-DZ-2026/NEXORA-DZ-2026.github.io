-- Keep AI evaluation and runtime telemetry private to the NEXORA owner.
ALTER POLICY "Users can read own NEXORA AI jobs" ON public.nexora_ai_generation_jobs
  USING ((select auth.uid()) = user_id);

ALTER POLICY nexora_ai_eval_suites_owner_read ON public.nexora_ai_eval_suites
  USING ((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

ALTER POLICY nexora_ai_eval_cases_owner_read ON public.nexora_ai_eval_cases
  USING ((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

ALTER POLICY nexora_ai_eval_runs_owner_read ON public.nexora_ai_eval_runs
  USING ((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

ALTER POLICY nexora_ai_eval_results_owner_read ON public.nexora_ai_eval_results
  USING ((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

ALTER POLICY nexora_ai_runtime_events_owner_read ON public.nexora_ai_runtime_events
  USING ((select auth.uid()) = '3ec455f7-810c-42db-a51c-534393ba2856'::uuid);

-- Index foreign keys used by joins and cascading operations.
CREATE INDEX IF NOT EXISTS nexora_ai_eval_results_case_id_idx
  ON public.nexora_ai_eval_results (case_id);

CREATE INDEX IF NOT EXISTS nexora_ai_video_render_jobs_project_id_idx
  ON public.nexora_ai_video_render_jobs (project_id);

CREATE INDEX IF NOT EXISTS nexora_ai_video_template_favorites_template_id_idx
  ON public.nexora_ai_video_template_favorites (template_id);
