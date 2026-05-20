-- packages/db/migrations/0006_cost_usage.sql
-- LLM cost tracking enhancements with daily aggregation views.
-- Builds on cost_usage table from 0001_init_schema.sql.

BEGIN;

-- Additional CHECK constraint ensuring cost_usd is non-negative
ALTER TABLE cost_usage DROP CONSTRAINT IF EXISTS cost_usage_cost_usd_non_negative;
ALTER TABLE cost_usage ADD CONSTRAINT cost_usage_cost_usd_non_negative
  CHECK (cost_usd IS NOT NULL AND cost_usd >= 0);

-- Enhanced indexes for cost aggregation queries
CREATE INDEX IF NOT EXISTS cost_usage_student_date_agg_idx
  ON cost_usage (student_id, created_at DESC, cost_usd) WHERE student_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS cost_usage_trace_cost_idx
  ON cost_usage (trace_id, cost_usd) WHERE trace_id IS NOT NULL;

-- v_daily_student_cost: daily cost per student view
CREATE OR REPLACE VIEW v_daily_student_cost AS
SELECT
  dc.student_id, dc.activity_date, up.display_name AS student_name, up.grade_level,
  sc.class_id, c.name_th AS class_name,
  SUM(dc.total_cost) AS daily_total_cost_usd,
  SUM(dc.total_tokens_in) AS daily_tokens_in,
  SUM(dc.total_tokens_out) AS daily_tokens_out,
  COUNT(dc.trace_id) AS llm_call_count,
  ARRAY_AGG(DISTINCT dc.model_id) AS models_used
FROM (
  SELECT cu.student_id, DATE(cu.created_at) AS activity_date, cu.trace_id, cu.model_id,
    SUM(cu.cost_usd) AS total_cost, SUM(cu.tokens_in) AS total_tokens_in, SUM(cu.tokens_out) AS total_tokens_out
  FROM cost_usage cu WHERE cu.student_id IS NOT NULL
  GROUP BY cu.student_id, DATE(cu.created_at), cu.trace_id, cu.model_id
) dc
JOIN user_profiles up ON up.id = dc.student_id
LEFT JOIN student_classes sc ON sc.student_id = dc.student_id
LEFT JOIN classes c ON c.id = sc.class_id
GROUP BY dc.student_id, dc.activity_date, up.display_name, up.grade_level, sc.class_id, c.name_th;

-- v_class_daily_cost: daily cost per class view
CREATE OR REPLACE VIEW v_class_daily_cost AS
SELECT c.id AS class_id, c.name_th AS class_name, c.grade_level,
  DATE(cu.created_at) AS activity_date, COUNT(DISTINCT cu.student_id) AS active_students,
  SUM(cu.cost_usd) AS daily_total_cost_usd, SUM(cu.tokens_in) AS daily_tokens_in,
  SUM(cu.tokens_out) AS daily_tokens_out, COUNT(*) AS llm_call_count
FROM cost_usage cu
JOIN student_classes sc ON sc.student_id = cu.student_id
JOIN classes c ON c.id = sc.class_id
WHERE cu.student_id IS NOT NULL
GROUP BY c.id, c.name_th, c.grade_level, DATE(cu.created_at);

-- Helper function: get student cost summary for a date range
CREATE OR REPLACE FUNCTION public.get_student_cost_summary(
  p_student_id uuid, p_start_date date DEFAULT CURRENT_DATE - INTERVAL '30 days',
  p_end_date date DEFAULT CURRENT_DATE
)
RETURNS TABLE (total_cost_usd numeric, total_tokens_in bigint, total_tokens_out bigint,
  llm_call_count bigint, avg_cost_per_call numeric, days_active int) AS $$
BEGIN
  RETURN QUERY
  SELECT COALESCE(SUM(cu.cost_usd), 0) AS total_cost_usd, COALESCE(SUM(cu.tokens_in), 0) AS total_tokens_in,
    COALESCE(SUM(cu.tokens_out), 0) AS total_tokens_out, COUNT(*)::bigint AS llm_call_count,
    CASE WHEN COUNT(*) > 0 THEN COALESCE(SUM(cu.cost_usd), 0) / COUNT(*) ELSE 0 END AS avg_cost_per_call,
    COUNT(DISTINCT DATE(cu.created_at))::int AS days_active
  FROM cost_usage cu
  WHERE cu.student_id = p_student_id AND DATE(cu.created_at) >= p_start_date AND DATE(cu.created_at) <= p_end_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function: get class cost summary for a date range
CREATE OR REPLACE FUNCTION public.get_class_cost_summary(
  p_class_id uuid, p_start_date date DEFAULT CURRENT_DATE - INTERVAL '30 days',
  p_end_date date DEFAULT CURRENT_DATE
)
RETURNS TABLE (total_cost_usd numeric, total_tokens_in bigint, total_tokens_out bigint,
  llm_call_count bigint, active_students int, avg_cost_per_student numeric) AS $$
BEGIN
  RETURN QUERY
  SELECT COALESCE(SUM(cu.cost_usd), 0) AS total_cost_usd, COALESCE(SUM(cu.tokens_in), 0) AS total_tokens_in,
    COALESCE(SUM(cu.tokens_out), 0) AS total_tokens_out, COUNT(*)::bigint AS llm_call_count,
    COUNT(DISTINCT cu.student_id)::int AS active_students,
    CASE WHEN COUNT(DISTINCT cu.student_id) > 0
      THEN COALESCE(SUM(cu.cost_usd), 0) / COUNT(DISTINCT cu.student_id) ELSE 0 END AS avg_cost_per_student
  FROM cost_usage cu
  JOIN student_classes sc ON sc.student_id = cu.student_id
  WHERE sc.class_id = p_class_id AND DATE(cu.created_at) >= p_start_date AND DATE(cu.created_at) <= p_end_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS policies for cost views
CREATE POLICY v_daily_student_cost_student_read ON v_daily_student_cost
  FOR SELECT TO authenticated USING (
    (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'student' AND student_id = auth.uid()
  );

CREATE POLICY v_daily_student_cost_teacher_read ON v_daily_student_cost
  FOR SELECT TO authenticated USING (
    (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'teacher'
    AND EXISTS (SELECT 1 FROM teacher_classes tc JOIN student_classes sc ON sc.class_id = tc.class_id
      WHERE tc.teacher_id = auth.uid() AND sc.student_id = v_daily_student_cost.student_id)
  );

CREATE POLICY v_class_daily_cost_teacher_read ON v_class_daily_cost
  FOR SELECT TO authenticated USING (
    (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'teacher'
    AND EXISTS (SELECT 1 FROM teacher_classes WHERE teacher_id = auth.uid() AND class_id = v_class_daily_cost.class_id)
  );

GRANT SELECT ON v_daily_student_cost TO authenticated;
GRANT SELECT ON v_class_daily_cost TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_cost_summary TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_class_cost_summary TO authenticated;

COMMIT;