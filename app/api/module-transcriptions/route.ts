import { NextResponse } from "next/server";
import { createProductionClient } from "@/lib/supabase/production-client";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const url = new URL(request.url);
    const moduleId = url.searchParams.get("moduleId");

    if (!moduleId || moduleId.trim() === "") {
        return NextResponse.json(
            { error: "moduleId es requerido" },
            { status: 400 }
        );
    }

    try {
        const supabaseProd = createProductionClient();

        const { data: lessonsData, error: lessonsError } = await supabaseProd
            .from("course_lessons")
            .select("id, title, transcription, order")
            .eq("module_id", moduleId)
            .eq("lesson_type", "video")
            .not("mux_asset_id", "is", null)
            .order("order", { ascending: true });

        if (lessonsError) {
            console.error("[module-transcriptions] course_lessons error:", lessonsError);
            return NextResponse.json(
                { error: "Error al obtener transcripciones" },
                { status: 500 }
            );
        }

        const allLessons = lessonsData ?? [];
        const lessonsWithTranscription = allLessons.filter(
            (lesson) => lesson.transcription !== null && lesson.transcription !== ""
        );

        return NextResponse.json({
            moduleId,
            lessonCount: allLessons.length,
            lessonsWithTranscription: lessonsWithTranscription.length,
            lessons: lessonsWithTranscription,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : "Error desconocido";
        console.error("[module-transcriptions]", err);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
