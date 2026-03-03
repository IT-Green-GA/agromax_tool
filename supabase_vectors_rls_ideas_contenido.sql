-- =============================================
-- Supabase Vectors Instance RLS Policies
-- Instance: clewbzzzbjawaxtsovpt (Vectors)
-- Table: public.ideas_contenido
-- =============================================
-- NOTA: El cliente vectors-client.ts usa createClient con anon key
-- SIN contexto de autenticacion (no hay cookies, no hay sesion).
-- Por lo tanto las politicas aplican al rol 'anon', NO 'authenticated'.
-- =============================================

-- Enable Row Level Security (RLS)
ALTER TABLE public.ideas_contenido ENABLE ROW LEVEL SECURITY;

-- Policies

-- 1. Select policy (para ideas-history/route.ts y get-existing-ideas.ts)
CREATE POLICY "Enable read for anon users"
ON public.ideas_contenido
FOR SELECT
TO anon
USING (true);

-- 2. Insert policy (para save-idea.ts)
CREATE POLICY "Enable insert for anon users"
ON public.ideas_contenido
FOR INSERT
TO anon
WITH CHECK (true);

-- NOTA: No se crean politicas UPDATE ni DELETE porque la app no las usa.
-- NOTA: La funcion RPC match_ideas se ejecuta con SECURITY DEFINER
--       por lo que no necesita politica RLS adicional.
