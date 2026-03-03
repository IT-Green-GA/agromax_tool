import { vectorsClient } from "@/lib/supabase/vectors-client";
import { createProductionClient } from "@/lib/supabase/production-client";
import { OpenAI } from "openai";
import { NextRequest, NextResponse } from "next/server";
import { TECHNICAL_SHEET_PROMPTS } from "@/lib/prompts/technical-sheet";
import { generateTechnicalSheetPdf } from "@/lib/pdf/technical-sheet-pdf";
import { uploadCourseTechnicalSheetPdf } from "@/lib/supabase/storage-upload";

export const dynamic = "force-dynamic";
// GPT-4o con transcripciones largas de curso puede tardar varios minutos
export const maxDuration = 300; // 5 minutos

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

async function generateAndUploadCoursePdf(
    sheetContent: string,
    courseId: string,
    courseTitle: string,
    stats: { totalModules: number; totalLessons: number; transcribedLessons: number; totalDuration: number }
): Promise<string | null> {
    try {
        // Reuse generateTechnicalSheetPdf passing courseTitle as moduleTitle and 'Ficha del Curso' as courseTitle
        const pdfBuffer = await generateTechnicalSheetPdf({
            sheetContent,
            moduleTitle: courseTitle,
            courseTitle: "Ficha del Curso",
            stats: {
                totalLessons: stats.totalLessons,
                transcribedLessons: stats.transcribedLessons,
                totalDuration: stats.totalDuration,
            },
        });
        const pdfUrl = await uploadCourseTechnicalSheetPdf({ courseId, pdfBuffer });
        return pdfUrl;
    } catch (err) {
        console.error("[course-technical-sheet] Error generating/uploading PDF:", err);
        return null; // No bloquear la respuesta si el PDF falla
    }
}

function cleanSheetContent(raw: string): string {
    return raw
        .replace(/^```markdown\s*/i, "")
        .replace(/^```\s*/, "")
        .replace(/\s*```$/, "")
        .trim();
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { courseId, forceRegenerate } = body as { courseId?: string; forceRegenerate?: boolean };

        // 1. Validar que courseId existe en el body
        if (!courseId || typeof courseId !== "string" || courseId.trim() === "") {
            return NextResponse.json(
                { error: "Se requiere courseId en el body" },
                { status: 400 }
            );
        }

        if (!process.env.OPENAI_API_KEY) {
            return NextResponse.json(
                { error: "La API Key de OpenAI no está configurada." },
                { status: 500 }
            );
        }

        const supabase = createProductionClient();

        // PASO 1: Fetch titulo del curso
        const { data: courseData, error: courseError } = await supabase
            .from("courses")
            .select("title")
            .eq("id", courseId)
            .single();

        if (courseError) {
            console.error("[course-technical-sheet] Error fetching course:", courseError);
            return NextResponse.json(
                { error: "Error al obtener el curso", details: courseError.message },
                { status: 500 }
            );
        }

        const courseTitle = courseData?.title ?? "Curso";

        // PASO 2: Fetch todos los modulos del curso
        const { data: modulesData, error: modulesError } = await supabase
            .from("course_modules")
            .select("id, title, order")
            .eq("course_id", courseId)
            .order("order", { ascending: true });

        if (modulesError) {
            console.error("[course-technical-sheet] Error fetching modules:", modulesError);
            return NextResponse.json(
                { error: "Error al obtener módulos", details: modulesError.message },
                { status: 500 }
            );
        }

        const allModules = modulesData ?? [];
        const moduleIds = allModules.map((m) => m.id as string);
        const totalModules = allModules.length;

        // PASO 3: Fetch todas las lecciones de esos modulos
        let allLessons: Array<{
            id: string;
            title: string;
            transcription: string | null;
            duration_minutes: number | null;
            order: number | null;
            module_id: string;
        }> = [];

        if (moduleIds.length > 0) {
            const { data: lessonsData, error: lessonsError } = await supabase
                .from("course_lessons")
                .select("id, title, transcription, duration_minutes, order, module_id")
                .in("module_id", moduleIds)
                .eq("lesson_type", "video")
                .order("order", { ascending: true });

            if (lessonsError) {
                console.error("[course-technical-sheet] Error fetching lessons:", lessonsError);
                return NextResponse.json(
                    { error: "Error al obtener lecciones", details: lessonsError.message },
                    { status: 500 }
                );
            }

            allLessons = (lessonsData ?? []) as typeof allLessons;
        }

        // PASO 4: Computar stats
        const totalLessons = allLessons.length;
        const transcribedLessons = allLessons.filter(
            (l) => l.transcription != null && String(l.transcription).length > 0
        ).length;
        const totalDuration = allLessons.reduce(
            (sum, l) => sum + (l.duration_minutes ?? 0),
            0
        );

        const stats = { totalModules, totalLessons, transcribedLessons, totalDuration };

        // PASO 5: Concatenar transcripciones AGRUPADAS por modulo
        const buildTranscriptions = (lessonSubset: typeof allLessons): string => {
            return allModules
                .map((mod) => {
                    const modLessons = lessonSubset.filter(
                        (l) => l.module_id === mod.id && l.transcription != null && String(l.transcription).length > 0
                    );
                    if (modLessons.length === 0) return null;

                    const lessonsText = modLessons
                        .map((l, idx) => `LECCION ${idx + 1}: ${l.title}\n${l.transcription}\n---`)
                        .join("\n\n");

                    return `MODULO: ${mod.title}\n${lessonsText}`;
                })
                .filter(Boolean)
                .join("\n\n========\n\n");
        };

        // currentLessonIds: IDs de lecciones con transcripción
        const currentLessonIds: string[] = allLessons
            .filter((l) => l.transcription != null && String(l.transcription).length > 0)
            .map((l) => l.id);

        // currentModuleIds: IDs de modulos que tienen al menos una leccion transcrita
        const currentModuleIds: string[] = allModules
            .filter((m) => currentLessonIds.some((lid) => allLessons.find((l) => l.id === lid && l.module_id === m.id)))
            .map((m) => m.id as string);

        // PASO 6: Buscar ficha existente en vectorsClient
        const { data: existingSheetData, error: sheetError } = await vectorsClient
            .from("course_technical_sheets")
            .select("*")
            .eq("course_id", courseId)
            .single();

        // PGRST116 = no rows found
        const existingSheet =
            sheetError?.code === "PGRST116" ? null : existingSheetData ?? null;

        if (sheetError && sheetError.code !== "PGRST116") {
            console.error("[course-technical-sheet] Error fetching existing sheet:", sheetError);
            return NextResponse.json(
                { error: "Error al buscar ficha existente", details: sheetError.message },
                { status: 500 }
            );
        }

        const modulesForResponse = allModules.map((m) => ({ title: m.title, order: m.order }));

        // PASO 7: Decidir qué hacer

        // CASO forceRegenerate: ignorar cache, generar completa y hacer UPSERT
        if (forceRegenerate === true) {
            if (transcribedLessons === 0) {
                return NextResponse.json({
                    sheet: null,
                    stats,
                    courseTitle,
                    modules: modulesForResponse,
                    cached: false,
                    message: "No hay transcripciones disponibles",
                });
            }

            const concatenatedTranscriptions = buildTranscriptions(allLessons);
            const { system, user } = TECHNICAL_SHEET_PROMPTS.generateCourseFull({
                courseTitle,
                modules: allModules.map((m) => ({ title: m.title, order: m.order as number })),
                transcriptions: concatenatedTranscriptions,
            });

            console.log(
                `[course-technical-sheet] forceRegenerate: Generando ficha completa para course="${courseTitle}", totalModules=${totalModules}, transcribedLessons=${transcribedLessons}`
            );

            const completionForce = await openai.chat.completions.create({
                model: "gpt-4o",
                messages: [
                    { role: "system", content: system },
                    { role: "user", content: user },
                ],
                temperature: 0.7,
            });

            const sheetContentForce = cleanSheetContent(
                completionForce.choices[0].message.content?.trim() ?? ""
            );

            // Generar y subir PDF
            const pdfUrl = await generateAndUploadCoursePdf(sheetContentForce, courseId, courseTitle, stats);

            // UPSERT: update si existe, insert si no
            if (existingSheet !== null) {
                const { error: upsertUpdateError } = await vectorsClient
                    .from("course_technical_sheets")
                    .update({
                        course_title: courseTitle,
                        sheet_content: sheetContentForce,
                        module_ids_included: currentModuleIds,
                        lesson_ids_included: currentLessonIds,
                        stats,
                        pdf_url: pdfUrl,
                        updated_at: new Date().toISOString(),
                    })
                    .eq("course_id", courseId);

                if (upsertUpdateError) {
                    console.error("[course-technical-sheet] Error updating sheet (forceRegenerate):", upsertUpdateError);
                }
            } else {
                const { error: upsertInsertError } = await vectorsClient
                    .from("course_technical_sheets")
                    .insert({
                        course_id: courseId,
                        course_title: courseTitle,
                        sheet_content: sheetContentForce,
                        module_ids_included: currentModuleIds,
                        lesson_ids_included: currentLessonIds,
                        stats,
                        pdf_url: pdfUrl,
                    });

                if (upsertInsertError) {
                    console.error("[course-technical-sheet] Error inserting sheet (forceRegenerate):", upsertInsertError);
                }
            }

            return NextResponse.json({
                sheet: sheetContentForce,
                stats,
                cached: false,
                isNew: true,
                pdfUrl,
                courseTitle,
                modules: modulesForResponse,
            });
        }

        // CASO A: No existe ficha
        if (existingSheet === null) {
            if (transcribedLessons === 0) {
                return NextResponse.json({
                    sheet: null,
                    stats,
                    courseTitle,
                    modules: modulesForResponse,
                    cached: false,
                    message: "No hay transcripciones disponibles",
                });
            }

            // Generar ficha COMPLETA
            const concatenatedTranscriptions = buildTranscriptions(allLessons);
            const { system, user } = TECHNICAL_SHEET_PROMPTS.generateCourseFull({
                courseTitle,
                modules: allModules.map((m) => ({ title: m.title, order: m.order as number })),
                transcriptions: concatenatedTranscriptions,
            });

            console.log(
                `[course-technical-sheet] CASO A: Generando ficha completa para course="${courseTitle}", totalModules=${totalModules}, transcribedLessons=${transcribedLessons}`
            );

            const completion = await openai.chat.completions.create({
                model: "gpt-4o",
                messages: [
                    { role: "system", content: system },
                    { role: "user", content: user },
                ],
                temperature: 0.7,
            });

            const sheetContent = cleanSheetContent(
                completion.choices[0].message.content?.trim() ?? ""
            );

            // Generar y subir PDF
            const pdfUrl = await generateAndUploadCoursePdf(sheetContent, courseId, courseTitle, stats);

            // Guardar en vectores
            const { error: insertError } = await vectorsClient
                .from("course_technical_sheets")
                .insert({
                    course_id: courseId,
                    course_title: courseTitle,
                    sheet_content: sheetContent,
                    module_ids_included: currentModuleIds,
                    lesson_ids_included: currentLessonIds,
                    stats,
                    pdf_url: pdfUrl,
                });

            if (insertError) {
                console.error("[course-technical-sheet] Error saving sheet:", insertError);
                // Devolver la ficha aunque no se haya podido guardar
            }

            return NextResponse.json({
                sheet: sheetContent,
                stats,
                cached: false,
                isNew: true,
                pdfUrl,
                courseTitle,
                modules: modulesForResponse,
            });
        }

        // CASO B / CASO C: Existe ficha — detectar modulos nuevos
        const savedModuleIds: string[] = existingSheet.module_ids_included ?? [];
        const newModuleIds = currentModuleIds.filter((id) => !savedModuleIds.includes(id));

        // CASO B: No hay modulos nuevos — devolver ficha guardada
        if (newModuleIds.length === 0) {
            return NextResponse.json({
                sheet: existingSheet.sheet_content,
                stats,
                cached: true,
                pdfUrl: existingSheet.pdf_url ?? null,
                courseTitle,
                modules: modulesForResponse,
            });
        }

        // CASO C: Hay modulos nuevos — actualización incremental
        const newModules = allModules.filter((m) => newModuleIds.includes(m.id as string));
        const newLessonsForNewModules = allLessons.filter(
            (l) => newModuleIds.includes(l.module_id)
        );

        const newTranscriptions = buildTranscriptions(newLessonsForNewModules);
        const moduleContext = newModules
            .map((m) => `- ${m.title}`)
            .join("\n");

        const { system, user } = TECHNICAL_SHEET_PROMPTS.generateCourseIncremental({
            courseTitle,
            existingSheet: existingSheet.sheet_content,
            newTranscriptions,
            moduleContext,
        });

        console.log(
            `[course-technical-sheet] CASO C: Actualizacion incremental para course="${courseTitle}", newModules=${newModuleIds.length}`
        );

        const completion = await openai.chat.completions.create({
            model: "gpt-4o",
            messages: [
                { role: "system", content: system },
                { role: "user", content: user },
            ],
            temperature: 0.7,
        });

        const updatedSheet = cleanSheetContent(
            completion.choices[0].message.content?.trim() ?? ""
        );

        // Generar y subir PDF
        const pdfUrl = await generateAndUploadCoursePdf(updatedSheet, courseId, courseTitle, stats);

        // UPDATE en vectores
        const { error: updateError } = await vectorsClient
            .from("course_technical_sheets")
            .update({
                course_title: courseTitle,
                sheet_content: updatedSheet,
                module_ids_included: currentModuleIds,
                lesson_ids_included: currentLessonIds,
                stats,
                pdf_url: pdfUrl,
                updated_at: new Date().toISOString(),
            })
            .eq("course_id", courseId);

        if (updateError) {
            console.error("[course-technical-sheet] Error updating sheet:", updateError);
            // Devolver la ficha actualizada aunque no se haya podido guardar
        }

        return NextResponse.json({
            sheet: updatedSheet,
            stats,
            cached: false,
            isUpdate: true,
            pdfUrl,
            courseTitle,
            modules: modulesForResponse,
        });
    } catch (error: unknown) {
        console.error("[course-technical-sheet] Error:", error);
        const message = error instanceof Error ? error.message : "Unknown error";
        return NextResponse.json(
            { error: "Error al generar la ficha técnica del curso", details: message },
            { status: 500 }
        );
    }
}
