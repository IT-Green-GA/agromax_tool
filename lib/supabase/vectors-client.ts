import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL_VECTORES;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY_VECTORES;

// Cliente para la base de datos de vectores (ideas_contenido)
// Si las variables de entorno no están configuradas, el cliente lanzará error al usarse (no al importarse)
export const vectorsClient: SupabaseClient = url && key
    ? createClient(url, key)
    : new Proxy({} as SupabaseClient, {
        get() {
            throw new Error(
                "vectorsClient no está configurado: faltan NEXT_PUBLIC_SUPABASE_URL_VECTORES o NEXT_PUBLIC_SUPABASE_ANON_KEY_VECTORES"
            );
        },
    });
