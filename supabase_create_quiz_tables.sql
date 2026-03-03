-- =============================================================================
-- Quiz Tables Schema for agromax_tools
-- Production schema reference — targets the production Supabase project.
-- Run this SQL manually in the Supabase Dashboard SQL editor.
-- =============================================================================

-- =============================================================================
-- NOTA: Para pruebas, ejecutar este SQL en el Supabase Dashboard SQL editor.
-- Si las tablas ya existen y quieres recrearlas, descomenta las líneas DROP TABLE.
-- =============================================================================

-- Descomenta estas líneas para recrear las tablas desde cero:
-- DROP TABLE IF EXISTS public.quiz_attempts CASCADE;
-- DROP TABLE IF EXISTS public.quiz_options CASCADE;
-- DROP TABLE IF EXISTS public.quiz_questions CASCADE;
-- DROP TABLE IF EXISTS public.quizzes CASCADE;

-- -----------------------------------------------------------------------------
-- Helper function: update updated_at timestamp automatically
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- TABLE 1: quizzes
-- Stores quiz definitions linked to a lesson (lesson_id is a logical reference
-- to the production DB — no real FK because they live in different databases).
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.quizzes (
  id                   UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  -- Logical reference to the lesson in the production database
  lesson_id            UUID        NOT NULL,
  title                TEXT        NOT NULL,
  description          TEXT,
  passing_score        INTEGER     DEFAULT 70,          -- Minimum score (%) to pass
  max_attempts         INTEGER     DEFAULT NULL,        -- NULL = unlimited attempts
  weight_percentage    NUMERIC(5,2) DEFAULT 0,          -- Weight in the module grade
  time_limit_minutes   INTEGER     DEFAULT NULL,        -- NULL = no time limit
  shuffle_questions    BOOLEAN     DEFAULT false,
  show_correct_answers BOOLEAN     DEFAULT true,
  created_at           TIMESTAMPTZ DEFAULT now(),
  updated_at           TIMESTAMPTZ DEFAULT now()
);

COMMENT ON TABLE  public.quizzes                        IS 'Quiz definitions associated with a course lesson.';
COMMENT ON COLUMN public.quizzes.lesson_id              IS 'Logical reference to the lesson in the production database (no FK — cross-DB).';
COMMENT ON COLUMN public.quizzes.passing_score          IS 'Minimum percentage score required to pass the quiz.';
COMMENT ON COLUMN public.quizzes.max_attempts           IS 'Maximum number of allowed attempts. NULL means unlimited.';
COMMENT ON COLUMN public.quizzes.weight_percentage      IS 'Percentage weight of this quiz in the overall module grade.';
COMMENT ON COLUMN public.quizzes.time_limit_minutes     IS 'Time limit in minutes. NULL means no time limit.';
COMMENT ON COLUMN public.quizzes.shuffle_questions      IS 'Whether to randomize question order for each attempt.';
COMMENT ON COLUMN public.quizzes.show_correct_answers   IS 'Whether to reveal correct answers after the attempt is completed.';

-- Trigger: keep updated_at current on every UPDATE
DROP TRIGGER IF EXISTS trg_quizzes_updated_at ON public.quizzes;
CREATE TRIGGER trg_quizzes_updated_at
  BEFORE UPDATE ON public.quizzes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Index: look up quizzes by lesson
CREATE INDEX IF NOT EXISTS idx_quizzes_lesson_id ON public.quizzes (lesson_id);

-- =============================================================================
-- TABLE 2: quiz_questions
-- Individual questions that belong to a quiz.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  quiz_id       UUID        NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  question_text TEXT        NOT NULL,
  -- Allowed question types
  question_type TEXT        NOT NULL CHECK (question_type IN ('multiple_choice', 'true_false')),
  points        INTEGER     DEFAULT 1,   -- Points awarded for a correct answer
  "order"       INTEGER     NOT NULL DEFAULT 0,  -- Display order within the quiz
  created_at    TIMESTAMPTZ DEFAULT now(),
  updated_at    TIMESTAMPTZ DEFAULT now()
);

COMMENT ON TABLE  public.quiz_questions               IS 'Questions that belong to a quiz.';
COMMENT ON COLUMN public.quiz_questions.quiz_id       IS 'Quiz this question belongs to.';
COMMENT ON COLUMN public.quiz_questions.question_type IS 'Type of question: multiple_choice or true_false.';
COMMENT ON COLUMN public.quiz_questions.points        IS 'Points awarded for answering this question correctly.';
COMMENT ON COLUMN public.quiz_questions."order"       IS 'Display order of the question within the quiz.';

-- Trigger: keep updated_at current on every UPDATE
DROP TRIGGER IF EXISTS trg_quiz_questions_updated_at ON public.quiz_questions;
CREATE TRIGGER trg_quiz_questions_updated_at
  BEFORE UPDATE ON public.quiz_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Index: look up questions by quiz
CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz_id ON public.quiz_questions (quiz_id);

-- =============================================================================
-- TABLE 3: quiz_options
-- Answer options for a quiz question (used for multiple_choice and true_false).
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.quiz_options (
  id           UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  question_id  UUID    NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  option_text  TEXT    NOT NULL,
  is_correct   BOOLEAN DEFAULT false,  -- Whether this option is the correct answer
  "order"      INTEGER NOT NULL DEFAULT 0,  -- Display order within the question
  explanation  TEXT    -- Optional explanation shown after the attempt
);

COMMENT ON TABLE  public.quiz_options              IS 'Answer options for a quiz question.';
COMMENT ON COLUMN public.quiz_options.question_id  IS 'Question this option belongs to.';
COMMENT ON COLUMN public.quiz_options.is_correct   IS 'True if this option is the correct answer.';
COMMENT ON COLUMN public.quiz_options."order"      IS 'Display order of the option within the question.';
COMMENT ON COLUMN public.quiz_options.explanation  IS 'Explanation shown to the user after the quiz is completed.';

-- Index: look up options by question
CREATE INDEX IF NOT EXISTS idx_quiz_options_question_id ON public.quiz_options (question_id);

-- =============================================================================
-- TABLE 4: quiz_attempts
-- Records each time a user attempts a quiz, including their answers and score.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id                   UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  quiz_id              UUID        NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  user_id              UUID        NOT NULL,  -- auth.uid() of the user taking the quiz
  score                NUMERIC(5,2) DEFAULT 0,   -- Final score as a percentage
  passed               BOOLEAN     DEFAULT false,
  started_at           TIMESTAMPTZ DEFAULT now(),
  completed_at         TIMESTAMPTZ,              -- NULL while the attempt is in progress
  -- JSONB map of question_id → selected option_id (or answer text for open_text)
  answers              JSONB       DEFAULT '{}'::jsonb,
  time_spent_seconds   INTEGER     DEFAULT 0     -- Total time spent on the attempt
);

COMMENT ON TABLE  public.quiz_attempts                  IS 'Records of user attempts on quizzes, including answers and scores.';
COMMENT ON COLUMN public.quiz_attempts.quiz_id          IS 'Quiz that was attempted.';
COMMENT ON COLUMN public.quiz_attempts.user_id          IS 'User who took the quiz (auth.uid()).';
COMMENT ON COLUMN public.quiz_attempts.score            IS 'Final score as a percentage (0–100).';
COMMENT ON COLUMN public.quiz_attempts.passed           IS 'Whether the user met the passing_score threshold.';
COMMENT ON COLUMN public.quiz_attempts.completed_at     IS 'Timestamp when the attempt was submitted. NULL if still in progress.';
COMMENT ON COLUMN public.quiz_attempts.answers          IS 'JSONB map of question_id to the selected option_id or open-text answer.';
COMMENT ON COLUMN public.quiz_attempts.time_spent_seconds IS 'Total seconds the user spent on this attempt.';

-- Indexes: common query patterns for attempts
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_id ON public.quiz_attempts (quiz_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_id ON public.quiz_attempts (user_id);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Pattern matches the rest of the project (see supabase_fix_rls_policy.sql and
-- supabase_create_processing_table.sql for reference).
-- =============================================================================

-- ── quizzes ──────────────────────────────────────────────────────────────────
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.quizzes;
CREATE POLICY "Enable read access for authenticated users"
  ON public.quizzes FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Enable insert for authenticated users" ON public.quizzes;
CREATE POLICY "Enable insert for authenticated users"
  ON public.quizzes FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable update for authenticated users" ON public.quizzes;
CREATE POLICY "Enable update for authenticated users"
  ON public.quizzes FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable delete for authenticated users" ON public.quizzes;
CREATE POLICY "Enable delete for authenticated users"
  ON public.quizzes FOR DELETE
  TO authenticated
  USING (true);

-- ── quiz_questions ────────────────────────────────────────────────────────────
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.quiz_questions;
CREATE POLICY "Enable read access for authenticated users"
  ON public.quiz_questions FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Enable insert for authenticated users" ON public.quiz_questions;
CREATE POLICY "Enable insert for authenticated users"
  ON public.quiz_questions FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable update for authenticated users" ON public.quiz_questions;
CREATE POLICY "Enable update for authenticated users"
  ON public.quiz_questions FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable delete for authenticated users" ON public.quiz_questions;
CREATE POLICY "Enable delete for authenticated users"
  ON public.quiz_questions FOR DELETE
  TO authenticated
  USING (true);

-- ── quiz_options ──────────────────────────────────────────────────────────────
ALTER TABLE public.quiz_options ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.quiz_options;
CREATE POLICY "Enable read access for authenticated users"
  ON public.quiz_options FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Enable insert for authenticated users" ON public.quiz_options;
CREATE POLICY "Enable insert for authenticated users"
  ON public.quiz_options FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable update for authenticated users" ON public.quiz_options;
CREATE POLICY "Enable update for authenticated users"
  ON public.quiz_options FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable delete for authenticated users" ON public.quiz_options;
CREATE POLICY "Enable delete for authenticated users"
  ON public.quiz_options FOR DELETE
  TO authenticated
  USING (true);

-- ── quiz_attempts ─────────────────────────────────────────────────────────────
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.quiz_attempts;
CREATE POLICY "Enable read access for authenticated users"
  ON public.quiz_attempts FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Enable insert for authenticated users" ON public.quiz_attempts;
CREATE POLICY "Enable insert for authenticated users"
  ON public.quiz_attempts FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable update for authenticated users" ON public.quiz_attempts;
CREATE POLICY "Enable update for authenticated users"
  ON public.quiz_attempts FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Enable delete for authenticated users" ON public.quiz_attempts;
CREATE POLICY "Enable delete for authenticated users"
  ON public.quiz_attempts FOR DELETE
  TO authenticated
  USING (true);
