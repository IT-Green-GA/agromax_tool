import { vectorsClient } from "@/lib/supabase/vectors-client";
import { createProductionClient } from "@/lib/supabase/production-client";
import { OpenAI } from "openai";
import { NextRequest, NextResponse } from "next/server";
import { TECHNICAL_SHEET_PROMPTS } from "@/lib/prompts/technical-sheet";
import { generateTechnicalSheetPdf } from "@/lib/pdf/technical-sheet-pdf";
import { uploadTechnicalSheetPdf } from "@/lib/supabase/storage-upload";

export const dynamic = "force-dynamic";
// GPT-4o con transcripciones largas puede tardar varios minutos
export const maxDuration = 300; // 5 minutos

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

async function generateAndUploadPdf(
    sheetContent: string,
    moduleId: string,
    moduleTitle: string,
    courseTitle: string,
    stats: { totalLessons: number; transcribedLessons: number; totalDuration: number }
): Promise<string | null> {
    try {
        const pdfBuffer = await generateTechnicalSheetPdf({ sheetContent, moduleTitle, courseTitle, stats });
        const pdfUrl = await uploadTechnicalSheetPdf({ moduleId, pdfBuffer });
        return pdfUrl;
    } catch (err) {
        console.error("[module-technical-sheet] Error generating/uploading PDF:", err);
        return null; // No bloquear la respuesta si el PDF falla
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { moduleId, forceRegenerate } = body as { moduleId?: string; forceRegenerate?: boolean };

        // 1. Validar que moduleId existe en el body
        if (!moduleId || typeof moduleId !== "string" || moduleId.trim() === "") {
            return NextResponse.json(
                { error: "Se requiere moduleId en el body" },
                { status: 400 }
            );
        }

        if (!process.env.OPENAI_API_KEY) {
            return NextResponse.json(
                { error: "La API Key de OpenAI no está configurada." },
                { status: 500 }
            );
        }

        // PASO 1: Leer lecciones actuales del módulo (producción)
        const supabase = createProductionClient();

        const { data: lessons, error: lessonsError } = await supabase
            .from("course_lessons")
            .select('id, title, description, transcription, duration_minutes, "order"')
            .eq("module_id", moduleId)
            .eq("lesson_type", "video")
            .order("order", { ascending: true });

        if (lessonsError) {
            console.error("[module-technical-sheet] Error fetching lessons:", lessonsError);
            return NextResponse.json(
                { error: "Error al obtener lecciones", details: lessonsError.message },
                { status: 500 }
            );
        }

        const { data: moduleData, error: moduleError } = await supabase
            .from("course_modules")
            .select("id, title, course_id, courses(title)")
            .eq("id", moduleId)
            .single();

        if (moduleError) {
            console.error("[module-technical-sheet] Error fetching module:", moduleError);
            return NextResponse.json(
                { error: "Error al obtener el módulo", details: moduleError.message },
                { status: 500 }
            );
        }

        const moduleTitle = moduleData?.title ?? "Módulo";
        const coursesData = moduleData?.courses;
        const courseTitle =
            Array.isArray(coursesData)
                ? (coursesData[0] as { title?: string })?.title ?? "Curso"
                : (coursesData as { title?: string } | null)?.title ?? "Curso";
        const courseId = moduleData?.course_id ?? "";

        const allLessons = lessons ?? [];
        const totalLessons = allLessons.length;
        const transcribedLessons = allLessons.filter(
            (l) => l.transcription != null && String(l.transcription).length > 0
        ).length;
        const totalDuration = allLessons.reduce(
            (sum, l) => sum + (l.duration_minutes ?? 0),
            0
        );

        const stats = { totalLessons, transcribedLessons, totalDuration };

        // currentLessonIds: IDs de lecciones con transcripción
        const currentLessonIds: string[] = allLessons
            .filter((l) => l.transcription != null && String(l.transcription).length > 0)
            .map((l) => l.id as string);

        // PASO 2: Buscar ficha existente en DB vectores
        const { data: existingSheetData, error: sheetError } = await vectorsClient
            .from("module_technical_sheets")
            .select("*")
            .eq("module_id", moduleId)
            .single();

        // PGRST116 = no rows found
        const existingSheet =
            sheetError?.code === "PGRST116" ? null : existingSheetData ?? null;

        if (sheetError && sheetError.code !== "PGRST116") {
            console.error("[module-technical-sheet] Error fetching existing sheet:", sheetError);
            return NextResponse.json(
                { error: "Error al buscar ficha existente", details: sheetError.message },
                { status: 500 }
            );
        }

        // PASO 3: Decidir qué hacer

        // CASO forceRegenerate: ignorar cache, generar completa y hacer UPSERT
        if (forceRegenerate === true) {
            if (transcribedLessons === 0) {
                return NextResponse.json({
                    sheet: null,
                    stats,
                    moduleTitle,
                    courseTitle,
                    cached: false,
                    message: "No hay transcripciones disponibles",
                });
            }

            const concatenatedTranscriptions = allLessons
                .filter((l) => l.transcription != null && String(l.transcription).length > 0)
                .map((l) => `LECCION ${(l.order ?? 0) + 1}: ${l.title}\n${l.transcription}\n---`)
                .join("\n\n");

            const transcriptionsForPrompt = concatenatedTranscriptions.substring(0, 100000);

            const userPrompt = TECHNICAL_SHEET_PROMPTS.generateFull({
                moduleTitle,
                courseTitle,
                transcriptions: transcriptionsForPrompt,
            });

            console.log(
                `[module-technical-sheet] forceRegenerate: Generando ficha completa para module="${moduleTitle}", course="${courseTitle}", transcribedLessons=${transcribedLessons}`
            );

            const completionForce = await openai.chat.completions.create({
                model: "gpt-4o",
                messages: [
                    { role: "system", content: TECHNICAL_SHEET_PROMPTS.systemPrompt },
                    { role: "user", content: userPrompt },
                ],
                temperature: 0.7,
            });

            let sheetContentForce = completionForce.choices[0].message.content?.trim() ?? "";
            sheetContentForce = sheetContentForce
                .replace(/^```markdown\s*/i, "")
                .replace(/^```\s*/, "")
                .replace(/\s*```$/, "")
                .trim();

            // Generar y subir PDF
            const pdfUrl = await generateAndUploadPdf(sheetContentForce, moduleId, moduleTitle, courseTitle, stats);

            // UPSERT: update si existe, insert si no
            if (existingSheet !== null) {
                const { error: upsertUpdateError } = await vectorsClient
                    .from("module_technical_sheets")
                    .update({
                        sheet_content: sheetContentForce,
                        lesson_ids_included: currentLessonIds,
                        stats,
                        pdf_url: pdfUrl,
                        updated_at: new Date().toISOString(),
                    })
                    .eq("module_id", moduleId);

                if (upsertUpdateError) {
                    console.error("[module-technical-sheet] Error updating sheet (forceRegenerate):", upsertUpdateError);
                }
            } else {
                const { error: upsertInsertError } = await vectorsClient
                    .from("module_technical_sheets")
                    .insert({
                        module_id: moduleId,
                        course_id: courseId,
                        module_title: moduleTitle,
                        course_title: courseTitle,
                        sheet_content: sheetContentForce,
                        lesson_ids_included: currentLessonIds,
                        stats,
                        pdf_url: pdfUrl,
                    });

                if (upsertInsertError) {
                    console.error("[module-technical-sheet] Error inserting sheet (forceRegenerate):", upsertInsertError);
                }
            }

            return NextResponse.json({
                sheet: sheetContentForce,
                stats,
                moduleTitle,
                courseTitle,
                cached: false,
                isNew: true,
                pdfUrl,
            });
        }

        // CASO A: No existe ficha
        if (existingSheet === null) {
            if (transcribedLessons === 0) {
                return NextResponse.json({
                    sheet: null,
                    stats,
                    moduleTitle,
                    courseTitle,
                    cached: false,
                    message: "No hay transcripciones disponibles",
                });
            }

            // Generar ficha COMPLETA
            const concatenatedTranscriptions = allLessons
                .filter((l) => l.transcription != null && String(l.transcription).length > 0)
                .map((l) => `LECCION ${(l.order ?? 0) + 1}: ${l.title}\n${l.transcription}\n---`)
                .join("\n\n");

            const transcriptionsForPrompt = concatenatedTranscriptions.substring(0, 100000);

            const userPrompt = TECHNICAL_SHEET_PROMPTS.generateFull({
                moduleTitle,
                courseTitle,
                transcriptions: transcriptionsForPrompt,
            });

            console.log(
                `[module-technical-sheet] CASO A: Generando ficha completa para module="${moduleTitle}", course="${courseTitle}", transcribedLessons=${transcribedLessons}`
            );

            const completion = await openai.chat.completions.create({
                model: "gpt-4o",
                messages: [
                    { role: "system", content: TECHNICAL_SHEET_PROMPTS.systemPrompt },
                    { role: "user", content: userPrompt },
                ],
                temperature: 0.7,
            });

            let sheetContent = completion.choices[0].message.content?.trim() ?? "";
            sheetContent = sheetContent
                .replace(/^```markdown\s*/i, "")
                .replace(/^```\s*/, "")
                .replace(/\s*```$/, "")
                .trim();

            // Generar y subir PDF
            const pdfUrl = await generateAndUploadPdf(sheetContent, moduleId, moduleTitle, courseTitle, stats);

            // Guardar en vectores
            const { error: insertError } = await vectorsClient
                .from("module_technical_sheets")
                .insert({
                    module_id: moduleId,
                    course_id: courseId,
                    module_title: moduleTitle,
                    course_title: courseTitle,
                    sheet_content: sheetContent,
                    lesson_ids_included: currentLessonIds,
                    stats,
                    pdf_url: pdfUrl,
                });

            if (insertError) {
                console.error("[module-technical-sheet] Error saving sheet:", insertError);
                // Devolver la ficha aunque no se haya podido guardar
            }

            return NextResponse.json({
                sheet: sheetContent,
                stats,
                moduleTitle,
                courseTitle,
                cached: false,
                isNew: true,
                pdfUrl,
            });
        }

        // CASO B / CASO C: Existe ficha — detectar videos nuevos
        const savedLessonIds: string[] = existingSheet.lesson_ids_included ?? [];
        const newLessonIds = currentLessonIds.filter((id) => !savedLessonIds.includes(id));

        // CASO B: No hay videos nuevos — devolver ficha guardada
        if (newLessonIds.length === 0) {
            return NextResponse.json({
                sheet: existingSheet.sheet_content,
                stats,
                moduleTitle,
                courseTitle,
                cached: true,
                pdfUrl: existingSheet.pdf_url ?? null,
            });
        }

        // CASO C: Hay videos nuevos — actualización incremental
        const newLessonsWithTranscriptions = allLessons.filter(
            (l) => newLessonIds.includes(l.id as string)
        );

        const newLessonsTranscriptions = newLessonsWithTranscriptions
            .map((l) => `LECCION NUEVA: ${l.title}\n${l.transcription}\n---`)
            .join("\n\n");

        const incrementalPrompt = TECHNICAL_SHEET_PROMPTS.generateIncremental({
            moduleTitle,
            courseTitle,
            existingSheet: existingSheet.sheet_content,
            newLessonsTranscriptions,
        });

        console.log(
            `[module-technical-sheet] CASO C: Actualizacion incremental para module="${moduleTitle}", newLessons=${newLessonIds.length}`
        );

        const completion = await openai.chat.completions.create({
            model: "gpt-4o",
            messages: [
                { role: "system", content: TECHNICAL_SHEET_PROMPTS.systemPrompt },
                { role: "user", content: incrementalPrompt },
            ],
            temperature: 0.7,
        });

        let updatedSheet = completion.choices[0].message.content?.trim() ?? "";
        updatedSheet = updatedSheet
            .replace(/^```markdown\s*/i, "")
            .replace(/^```\s*/, "")
            .replace(/\s*```$/, "")
            .trim();

        // Generar y subir PDF
        const pdfUrl = await generateAndUploadPdf(updatedSheet, moduleId, moduleTitle, courseTitle, stats);

        // UPDATE en vectores
        const { error: updateError } = await vectorsClient
            .from("module_technical_sheets")
            .update({
                sheet_content: updatedSheet,
                lesson_ids_included: currentLessonIds,
                stats,
                pdf_url: pdfUrl,
                updated_at: new Date().toISOString(),
            })
            .eq("module_id", moduleId);

        if (updateError) {
            console.error("[module-technical-sheet] Error updating sheet:", updateError);
            // Devolver la ficha actualizada aunque no se haya podido guardar
        }

        return NextResponse.json({
            sheet: updatedSheet,
            stats,
            moduleTitle,
            courseTitle,
            cached: false,
            isUpdate: true,
            newLessonsCount: newLessonIds.length,
            pdfUrl,
        });
    } catch (error: unknown) {
        console.error("[module-technical-sheet] Error:", error);
        const message = error instanceof Error ? error.message : "Unknown error";
        return NextResponse.json(
            { error: "Error al generar la ficha técnica", details: message },
            { status: 500 }
        );
    }
}
