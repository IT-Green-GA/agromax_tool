import { NextResponse } from 'next/server';
import { vectorsClient } from '@/lib/supabase/vectors-client';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Intentar con post_type primero
    const { data, error } = await vectorsClient
      .from('ideas_contenido')
      .select('id, titulo, contenido, post_type, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('[ideas-history] Error con post_type, reintentando sin él:', error);

      // Approach defensivo: reintentar sin post_type si la columna no existe
      const { data: dataFallback, error: errorFallback } = await vectorsClient
        .from('ideas_contenido')
        .select('id, titulo, contenido, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (errorFallback) {
        console.error('[ideas-history] Error:', errorFallback);
        return NextResponse.json({ error: errorFallback.message }, { status: 502 });
      }

      return NextResponse.json({ ideas: dataFallback || [] });
    }

    return NextResponse.json({ ideas: data || [] });
  } catch (err) {
    console.error('[ideas-history] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error interno' },
      { status: 500 }
    );
  }
}
