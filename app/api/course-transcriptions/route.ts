import { NextResponse } from "next/server";
import { createProductionClient } from "@/lib/supabase/production-client";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");

    try {
        const supabase = createProductionClient();

        // GET /api/course-transcriptions?id=LESSON_ID → transcripción completa
        if (id) {
            const { data, error } = await supabase
                .from("course_lessons")
                .select("id, title, transcription")
                .eq("id", id)
                .single();

            if (error) {
                if (error.code === "PGRST116") {
                    return NextResponse.json(
                        { error: "Lección no encontrada" },
                        { status: 404 }
                    );
                }
                console.error("[course-transcriptions] error fetching lesson:", error);
                return NextResponse.json(
                    { error: error.message },
                    { status: 500 }
                );
            }

            return NextResponse.json({ lesson: data });
        }

        // GET /api/course-transcriptions → lista de lecciones con preview
        const { data, error } = await supabase
            .from("course_lessons")
            .select(
                "id, title, transcription, module_id, course_modules(title, course_id, courses(title))"
            )
            .not("transcription", "is", null)
            .order("created_at", { ascending: false })
            .limit(50);

        if (error) {
            console.error("[course-transcriptions] error fetching lessons:", error);
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            );
        }

        const rows = data ?? [];

        // Filtrar lecciones con transcripción de más de 100 caracteres
        const filtered = rows.filter(
            (lesson) =>
                lesson.transcription && lesson.transcription.length > 100
        );

        const lessons = filtered.map((lesson) => {
            const rawMod = lesson.course_modules;
            const mod = (Array.isArray(rawMod) ? rawMod[0] : rawMod) as
                | { title: string; course_id: string; courses: { title: string } | { title: string }[] | null }
                | null;
            const coursesRaw = mod?.courses;
            const courseTitle = Array.isArray(coursesRaw)
                ? (coursesRaw[0]?.title ?? null)
                : (coursesRaw?.title ?? null);

            return {
                id: lesson.id,
                title: lesson.title,
                module_title: mod?.title ?? null,
                course_title: courseTitle,
                transcription_preview:
                    lesson.transcription!.substring(0, 200) + "...",
                transcription_length: lesson.transcription!.length,
            };
        });

        return NextResponse.json({ lessons });
    } catch (err) {
        const message =
            err instanceof Error ? err.message : "Error desconocido";
        console.error("[course-transcriptions]", err);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
