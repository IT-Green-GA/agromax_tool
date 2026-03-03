-- ============================================================
-- Tabla: module_technical_sheets
-- Base de datos: Supabase Vectores (NEXT_PUBLIC_SUPABASE_URL_VECTORES)
-- Ejecutar en el SQL Editor del dashboard de Supabase vectores
-- ============================================================

CREATE TABLE IF NOT EXISTS module_technical_sheets (
    id                  uuid            DEFAULT gen_random_uuid() PRIMARY KEY,
    module_id           text            NOT NULL,
    course_id           text            NOT NULL,
    module_title        text            NOT NULL,
    course_title        text            NOT NULL,
    sheet_content       text            NOT NULL,
    lesson_ids_included jsonb           NOT NULL DEFAULT '[]',
    stats               jsonb           DEFAULT '{}',
    created_at          timestamptz     DEFAULT now(),
    updated_at          timestamptz     DEFAULT now()
);

-- Indice UNIQUE: una ficha tecnica por modulo
CREATE UNIQUE INDEX IF NOT EXISTS module_technical_sheets_module_id_key
    ON module_technical_sheets (module_id);

-- Comentarios de columnas
COMMENT ON TABLE  module_technical_sheets                    IS 'Fichas tecnicas generadas por IA para cada modulo de curso';
COMMENT ON COLUMN module_technical_sheets.module_id          IS 'ID del modulo en la DB de produccion (NO es FK, es otra DB)';
COMMENT ON COLUMN module_technical_sheets.course_id          IS 'ID del curso al que pertenece el modulo';
COMMENT ON COLUMN module_technical_sheets.module_title       IS 'Titulo del modulo';
COMMENT ON COLUMN module_technical_sheets.course_title       IS 'Titulo del curso';
COMMENT ON COLUMN module_technical_sheets.sheet_content      IS 'Contenido de la ficha tecnica en formato Markdown';
COMMENT ON COLUMN module_technical_sheets.lesson_ids_included IS 'Array JSON con los IDs de lecciones que cubre esta ficha';
COMMENT ON COLUMN module_technical_sheets.stats              IS 'Estadisticas: totalLessons, transcribedLessons, totalDuration';

-- ============================================================
-- RLS Policies: permitir acceso completo con anon key (pruebas)
-- ============================================================
ALTER TABLE module_technical_sheets ENABLE ROW LEVEL SECURITY;

-- Permitir SELECT a todos (anon)
CREATE POLICY "Allow select for anon" ON module_technical_sheets
    FOR SELECT USING (true);

-- Permitir INSERT a todos (anon)
CREATE POLICY "Allow insert for anon" ON module_technical_sheets
    FOR INSERT WITH CHECK (true);

-- Permitir UPDATE a todos (anon)
CREATE POLICY "Allow update for anon" ON module_technical_sheets
    FOR UPDATE USING (true) WITH CHECK (true);

-- Permitir DELETE a todos (anon)
CREATE POLICY "Allow delete for anon" ON module_technical_sheets
    FOR DELETE USING (true);
