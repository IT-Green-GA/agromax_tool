import { NextRequest, NextResponse } from "next/server";
import { createProductionClient } from "@/lib/supabase/production-client";

export const dynamic = "force-dynamic";

/**
 * Inserta una nueva lección de video en course_lessons (Supabase producción).
 * Se usa cuando el usuario pulsa "Subir a Agromax" en el modal de detalles del video.
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const {
            module_id,
            title,
            description,
            transcription,
            duration_minutes,
            mux_asset_id,
            mux_playback_id,
        } = body;

        if (!module_id || !title || !mux_asset_id || !mux_playback_id) {
            return NextResponse.json(
                { error: "Faltan campos requeridos: module_id, title, mux_asset_id, mux_playback_id" },
                { status: 400 }
            );
        }

        const supabase = createProductionClient();

        // Obtener el siguiente "order" en el módulo
        const { data: existingLessons, error: orderError } = await supabase
            .from("course_lessons")
            .select("order")
            .eq("module_id", module_id)
            .order("order", { ascending: false })
            .limit(1);

        if (orderError) {
            console.error("[production-lessons/insert] Error fetching order:", orderError);
            return NextResponse.json(
                { error: orderError.message },
                { status: 502 }
            );
        }

        const nextOrder = existingLessons?.length
            ? (existingLessons[0].order ?? -1) + 1
            : 0;

        const { data: inserted, error } = await supabase
            .from("course_lessons")
            .insert({
                module_id,
                title: title.trim(),
                description: description?.trim() || null,
                lesson_type: "video",
                content_url: null,
                order: nextOrder,
                duration_minutes: duration_minutes != null ? Number(duration_minutes) : null,
                is_free_preview: false,
                mux_asset_id: mux_asset_id.trim(),
                mux_playback_id: mux_playback_id.trim(),
                mux_asset_status: "ready",
                transcription: transcription?.trim() || null,
            })
            .select()
            .single();

        if (error) {
            console.error("[production-lessons/insert] Insert error:", error);
            return NextResponse.json(
                { error: error.message, details: error.details },
                { status: 502 }
            );
        }

        return NextResponse.json(inserted);
    } catch (err) {
        console.error("[production-lessons/insert] Error:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Internal Server Error" },
            { status: 500 }
        );
    }
}
