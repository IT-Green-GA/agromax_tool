import { NextResponse } from "next/server";
import { createProductionClient } from "@/lib/supabase/production-client";

export const dynamic = 'force-dynamic';

export type ProductionLessonRow = {
    id: string;
    module_id: string;
    title: string;
    description: string | null;
    lesson_type: string;
    content_url: string | null;
    order: number;
    duration_minutes: number | null;
    mux_asset_id: string | null;
    mux_playback_id: string | null;
    mux_asset_status: string | null;
    created_at: string;
    transcription?: string | null;
    // New fields for processing status
    processing_status?: "red" | "yellow" | "green";
    missing_fields_count?: number;
    filled_fields_count?: number;
    total_fields_count?: number;
    missing_fields?: string[];
    course_modules: {
        id: string;
        course_id: string;
        title: string;
        order: number;
        courses: {
            id: string;
            title: string;
            community_id: string;
            communities: {
                id: string;
                name: string;
            } | null;
        } | null;
    } | null;
};

/** Nodo de jerarquía para el frontend (incluye todos los módulos, tengan o no videos) */
export type HierarchyModule = {
    id: string;
    title: string;
    order: number;
    lessons: ProductionLessonRow[];
};
export type HierarchyCourse = {
    id: string;
    title: string;
    modules: HierarchyModule[];
};
export type HierarchyCommunity = {
    id: string;
    name: string;
    courses: HierarchyCourse[];
};

export async function GET(request: Request) {
    const url = new URL(request.url);
    const debugMode = url.searchParams.get("debug") === "1";

    const debug: Record<string, unknown> = {};

    try {
        const supabaseProd = createProductionClient();

        // 1. Catálogo completo (todos los módulos, para que aparezcan los vacíos)
        const { data: communitiesData, error: communitiesError } = await supabaseProd
            .from("communities")
            .select("id, name")
            .order("name");

        if (communitiesError) {
            console.error("[production-lessons] communities error:", communitiesError);
            return NextResponse.json(
                { error: communitiesError.message },
                { status: 502 }
            );
        }

        const communities = communitiesData ?? [];
        debug.step1_communities = { total: communities.length };
        const communityIds = communities.map((c) => c.id);

        let courses: { id: string; title: string; community_id: string }[] = [];
        if (communityIds.length > 0) {
            const { data: coursesData, error: coursesError } = await supabaseProd
                .from("courses")
                .select("id, title, community_id")
                .in("community_id", communityIds);
            if (coursesError) {
                console.error("[production-lessons] courses error:", coursesError);
                return NextResponse.json({ error: coursesError.message }, { status: 502 });
            }
            courses = coursesData ?? [];
        }

        const courseIds = courses.map((c) => c.id);

        let modules: { id: string; course_id: string; title: string; order: number | null }[] = [];
        if (courseIds.length > 0) {
            const { data: modulesData, error: modulesError } = await supabaseProd
                .from("course_modules")
                .select("id, course_id, title, \"order\"")
                .in("course_id", courseIds)
                .order("order", { ascending: true });
            if (modulesError) {
                console.error("[production-lessons] course_modules error:", modulesError);
                return NextResponse.json(
                    { error: modulesError.message },
                    { status: 502 }
                );
            }
            modules = modulesData ?? [];
        }

        debug.step2_courses = { total: courses.length };
        debug.step3_modules = { total: modules.length };
        const modulesById = Object.fromEntries(modules.map((m) => [m.id, m]));
        const coursesById = Object.fromEntries(courses.map((c) => [c.id, c]));
        const communitiesById = Object.fromEntries(communities.map((c) => [c.id, c]));

        // 2. Lecciones de video con Mux (para rellenar los módulos que tengan)
        const { data: lessonsData, error: lessonsError } = await supabaseProd
            .from("course_lessons")
            .select(
                "id, module_id, title, description, lesson_type, content_url, \"order\", duration_minutes, mux_asset_id, mux_playback_id, mux_asset_status, created_at, transcription"
            )
            .eq("lesson_type", "video")
            .not("mux_asset_id", "is", null)
            .order("created_at", { ascending: true });

        if (lessonsError) {
            console.error("[production-lessons] course_lessons error:", lessonsError);
            return NextResponse.json(
                { error: lessonsError.message, details: lessonsError.details },
                { status: 502 }
            );
        }

        const lessons = lessonsData ?? [];
        debug.step4_lessons = { total: lessons.length };

        // 6. Armar respuesta con la misma forma que espera el cliente + STATUS PROCESAMIENTO
        const lessonsWithContext: ProductionLessonRow[] = lessons.map((lesson) => {
            const mod = modulesById[lesson.module_id];
            const course = mod ? coursesById[mod.course_id] : null;
            const community = course ? communitiesById[course.community_id] : null;

            // Determinar status basado solo en transcription de course_lessons
            const hasTranscription = !!(lesson as { transcription?: string | null }).transcription;
            const status: "red" | "green" = hasTranscription ? "green" : "red";
            const missingFields: string[] = [];
            const totalCount = 1;
            const filledCount = hasTranscription ? 1 : 0;

            if (!hasTranscription) missingFields.push("transcripción");

            return {
                ...lesson,
                order: (lesson as { order?: number }).order ?? 0,
                // Inject new fields into the response (Check frontend type definition compatibility)
                processing_status: status,
                missing_fields_count: missingFields.length,
                total_fields_count: totalCount,
                filled_fields_count: filledCount,
                missing_fields: missingFields,

                course_modules: mod
                    ? {
                        id: mod.id,
                        course_id: mod.course_id,
                        title: mod.title,
                        order: mod.order ?? 0,
                        courses: course
                            ? {
                                id: course.id,
                                title: course.title,
                                community_id: course.community_id,
                                communities: community
                                    ? { id: community.id, name: community.name }
                                    : null,
                            }
                            : null,
                    }
                    : null,
            };
        });

        // 7. Jerarquía completa: todos los módulos (incluidos los que tienen 0 videos)
        const lessonsByModuleId = new Map<string, ProductionLessonRow[]>();
        for (const l of lessonsWithContext) {
            if (!lessonsByModuleId.has(l.module_id)) lessonsByModuleId.set(l.module_id, []);
            lessonsByModuleId.get(l.module_id)!.push(l);
        }

        const hierarchy: HierarchyCommunity[] = communities
            .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
            .map((comm) => {
                const commCourses = courses
                    .filter((c) => c.community_id === comm.id)
                    .sort((a, b) => (a.title || "").localeCompare(b.title || ""));
                return {
                    id: comm.id,
                    name: comm.name,
                    courses: commCourses.map((course) => {
                        const courseModules = modules
                            .filter((m) => m.course_id === course.id)
                            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
                        return {
                            id: course.id,
                            title: course.title,
                            modules: courseModules.map((mod) => ({
                                id: mod.id,
                                title: mod.title,
                                order: mod.order ?? 0,
                                lessons: lessonsByModuleId.get(mod.id) ?? [],
                            })),
                        };
                    }),
                };
            });

        debug.step8_resultado = {
            totalLessons: lessonsWithContext.length,
            totalCommunities: hierarchy.length,
            totalCourses: hierarchy.reduce((acc, c) => acc + c.courses.length, 0),
            totalModules: hierarchy.reduce((acc, c) => acc + c.courses.reduce((a, co) => a + co.modules.length, 0), 0),
        };

        return NextResponse.json({
            lessons: lessonsWithContext,
            hierarchy,
            ...(debugMode && { debug }),
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : "Error desconocido";
        console.error("[production-lessons]", err);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
