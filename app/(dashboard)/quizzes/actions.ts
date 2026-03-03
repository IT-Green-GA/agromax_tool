"use server";

import { runQuizGeneratorAgent } from "@/lib/agents/quiz-generator-agent";
import { createProductionClient } from "@/lib/supabase/production-client";
import type {
    GeneratedQuiz,
    QuizWithQuestions,
} from "@/lib/types/quiz";

// ─── Result types ────────────────────────────────────────────────────────────

type GenerateQuizResult =
    | { success: true; quiz: GeneratedQuiz }
    | { success: false; error: string };

type SaveQuizResult =
    | { success: true; quizId: string; lessonId: string }
    | { success: false; error: string };

type FetchQuizzesResult =
    | { success: true; quizzes: QuizWithQuestions[] }
    | { success: false; error: string };

type DeleteQuizResult =
    | { success: true }
    | { success: false; error: string };

type UpdateQuizResult = { success: true } | { success: false; error: string };
type UpdateQuestionResult = { success: true } | { success: false; error: string };
type DeleteQuestionResult = { success: true } | { success: false; error: string };

type AddQuestionResult =
    | { success: true; question: { id: string; options: Array<{ id: string; order: number }> } }
    | { success: false; error: string };

// ─── Editable field types ─────────────────────────────────────────────────────

type QuizUpdate = {
    title: string;
    description: string | null;
    passing_score: number;
    time_limit_minutes: number | null;
    shuffle_questions: boolean;
    show_correct_answers: boolean;
};

type QuestionUpdate = {
    question_text: string;
    question_type: "multiple_choice" | "true_false";
    points: number;
    options: Array<{
        id: string;
        option_text: string;
        is_correct: boolean;
        explanation: string | null;
    }>;
};

// ─── Helper ───────────────────────────────────────────────────────────────────

/**
 * Extrae JSON válido de la respuesta del agente, limpiando bloques de código
 * markdown, texto antes/después del JSON, y otros artefactos comunes.
 */
function extractJSON(raw: string): string {
    let text = raw.trim();

    // 1. Remover bloques ```json ... ``` o ``` ... ```
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
        text = codeBlockMatch[1].trim();
    }

    // 2. Si aún tiene ``` sueltos, removerlos
    text = text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");

    // 3. Extraer desde la primera { hasta la última }
    const firstBrace = text.indexOf("{");
    const lastBrace = text.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        text = text.substring(firstBrace, lastBrace + 1);
    }

    return text;
}

// ─── Server Actions ───────────────────────────────────────────────────────────

/**
 * Genera un quiz para un módulo usando las transcripciones de sus lecciones.
 * Usa createProductionClient() para leer course_lessons del proyecto de producción.
 */
export async function generateQuiz(
    moduleId: string,
    moduleTitle: string
): Promise<GenerateQuizResult> {
    try {
        // 1. Fetch transcripciones desde la base de datos de producción
        const productionClient = createProductionClient();
        const { data: lessons, error: lessonsError } = await productionClient
            .from("course_lessons")
            .select("title, transcription")
            .eq("module_id", moduleId)
            .eq("lesson_type", "video")
            .not("mux_asset_id", "is", null)
            .not("transcription", "is", null)
            .order("order", { ascending: true });

        if (lessonsError) {
            console.error("Error fetching transcriptions:", lessonsError);
            return { success: false, error: `Error al obtener transcripciones: ${lessonsError.message}` };
        }

        // 2. Validar que hay al menos 1 transcripción
        const validLessons = (lessons ?? []).filter(
            (l) => l.transcription && l.transcription.trim().length > 0
        );

        if (validLessons.length === 0) {
            return {
                success: false,
                error: "No hay transcripciones disponibles para este módulo. Asegúrate de que las lecciones tengan transcripciones.",
            };
        }

        // 3. Construir prompt con moduleTitle y transcripciones concatenadas con separadores por video
        const transcriptionsText = validLessons
            .map((lesson, index) => `--- Video ${index + 1}: ${lesson.title} ---\n${lesson.transcription}`)
            .join("\n\n");

        const prompt = `Genera un quiz para el módulo: ${moduleTitle}\n\nTRANSCRIPCIONES DE LOS VIDEOS DEL MÓDULO:\n\n${transcriptionsText}\n\n`;

        // 4. Llamar al agente generador de quizzes
        const agentResult = await runQuizGeneratorAgent(prompt);

        // 5. Parsear JSON del resultado (extraer JSON si viene envuelto en markdown)
        const jsonText = extractJSON(agentResult.output_text);

        let parsed: GeneratedQuiz;
        try {
            parsed = JSON.parse(jsonText);
        } catch (parseError) {
            console.error("Error parsing quiz agent JSON output:", agentResult.output_text);
            console.error("Extracted text attempted:", jsonText);
            console.error("Parse error:", parseError);
            return { success: false, error: "El agente devolvió un formato inválido. Intenta de nuevo." };
        }

        if (!parsed.questions || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
            return { success: false, error: "El agente no generó preguntas válidas. Intenta de nuevo." };
        }

        // 6. Retornar el quiz generado
        return { success: true, quiz: parsed };
    } catch (error) {
        console.error("Error in generateQuiz:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al generar el quiz";
        return { success: false, error: message };
    }
}

/**
 * Guarda un quiz generado en la base de datos de producción.
 * Acepta un moduleId, consulta course_lessons para obtener el primer lesson_id
 * del módulo, y lo usa como FK anchor en la tabla quizzes.
 * Inserta en orden: quizzes → quiz_questions → quiz_options.
 */
export async function saveQuiz(
    moduleId: string,
    quiz: GeneratedQuiz
): Promise<SaveQuizResult> {
    try {
        const supabase = createProductionClient();

        // 1a. Obtener el último orden del módulo para colocar el quiz al final
        const { data: lastLesson } = await supabase
            .from("course_lessons")
            .select("order")
            .eq("module_id", moduleId)
            .order("order", { ascending: false })
            .limit(1)
            .single();

        const nextOrder = (lastLesson?.order ?? -1) + 1;

        // 1. Crear registro en course_lessons con lesson_type="quiz"
        const { data: lessonData, error: lessonInsertError } = await supabase
            .from("course_lessons")
            .insert([{
                module_id: moduleId,
                title: quiz.title,
                description: quiz.description,
                lesson_type: "quiz",
                content_url: null,
                order: nextOrder,
                duration_minutes: null,
                is_free_preview: false,
                mux_asset_id: null,
                mux_playback_id: null,
                mux_asset_status: "preparing",
                transcription: null,
                suggested_questions: null,
            }])
            .select("id")
            .single();

        if (lessonInsertError || !lessonData) {
            console.error("Error creating quiz lesson:", lessonInsertError);
            return { success: false, error: `Error al crear la lección del quiz: ${lessonInsertError?.message ?? "desconocido"}` };
        }

        const lessonId = lessonData.id;

        // 2. Insertar en quizzes
        const { data: quizData, error: quizError } = await supabase
            .from("quizzes")
            .insert([{
                lesson_id: lessonId,
                title: quiz.title,
                description: quiz.description,
                passing_score: quiz.passing_score,
                shuffle_questions: false,
                show_correct_answers: true,
            }])
            .select("id")
            .single();

        if (quizError) {
            console.error("Error inserting quiz:", quizError);
            return { success: false, error: `Error al guardar el quiz: ${quizError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
        }

        const quizId = quizData.id;

        // 3. Para cada pregunta, insertar en quiz_questions y luego en quiz_options
        for (const question of quiz.questions) {
            // a. Insertar pregunta
            const { data: questionData, error: questionError } = await supabase
                .from("quiz_questions")
                .insert([{
                    quiz_id: quizId,
                    question_text: question.question_text,
                    question_type: question.question_type,
                    points: question.points,
                    order: question.order,
                }])
                .select("id")
                .single();

            if (questionError) {
                console.error("Error inserting quiz question:", questionError);
                return { success: false, error: `Error al guardar la pregunta: ${questionError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
            }

            const questionId = questionData.id;

            // b. Insertar opciones de la pregunta (si las hay)
            if (question.options && question.options.length > 0) {
                const optionsToInsert = question.options.map((option) => ({
                    question_id: questionId,
                    option_text: option.option_text,
                    is_correct: option.is_correct,
                    order: option.order,
                    explanation: option.explanation,
                }));

                const { error: optionsError } = await supabase
                    .from("quiz_options")
                    .insert(optionsToInsert);

                if (optionsError) {
                    console.error("Error inserting quiz options:", optionsError);
                    return { success: false, error: `Error al guardar las opciones: ${optionsError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
                }
            }
        }

        return { success: true, quizId, lessonId };
    } catch (error) {
        console.error("Error in saveQuiz:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al guardar el quiz";
        return { success: false, error: message };
    }
}

/**
 * Obtiene todos los quizzes de un módulo con sus preguntas y opciones anidadas.
 * Acepta un moduleId y primero consulta course_lessons para obtener TODOS los
 * lesson IDs del módulo (de cualquier lesson_type), luego busca quizzes donde
 * lesson_id esté en ese array.
 */
export async function fetchQuizzesByModule(
    moduleId: string
): Promise<FetchQuizzesResult> {
    try {
        // If moduleId is empty, return empty
        if (!moduleId) {
            return { success: true, quizzes: [] };
        }

        const supabase = createProductionClient();

        // 1. Query ALL lesson IDs for this module (all lesson_types)
        const { data: lessons, error: lessonsError } = await supabase
            .from("course_lessons")
            .select("id")
            .eq("module_id", moduleId);

        if (lessonsError) {
            console.error("Error fetching lesson IDs for module:", lessonsError);
            return { success: false, error: `Error al obtener lecciones del módulo: ${lessonsError.message}` };
        }

        const allLessonIds = (lessons ?? []).map((l) => l.id);

        if (allLessonIds.length === 0) {
            return { success: true, quizzes: [] };
        }

        // 2. Query quizzes WHERE lesson_id IN allLessonIds, order by created_at DESC
        const { data: quizzes, error: quizzesError } = await supabase
            .from("quizzes")
            .select("*")
            .in("lesson_id", allLessonIds)
            .order("created_at", { ascending: false });

        if (quizzesError) {
            console.error("Error fetching quizzes:", quizzesError);
            return { success: false, error: `${quizzesError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
        }

        if (!quizzes || quizzes.length === 0) {
            return { success: true, quizzes: [] };
        }

        // 3. Para cada quiz, obtener preguntas y opciones
        const quizzesWithQuestions: QuizWithQuestions[] = [];

        for (const quiz of quizzes) {
            // Query quiz_questions WHERE quiz_id, order by order
            const { data: questions, error: questionsError } = await supabase
                .from("quiz_questions")
                .select("*")
                .eq("quiz_id", quiz.id)
                .order("order", { ascending: true });

            if (questionsError) {
                console.error("Error fetching quiz questions:", questionsError);
                return { success: false, error: `${questionsError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
            }

            const questionsWithOptions = [];

            for (const question of questions ?? []) {
                // Query quiz_options WHERE question_id, order by order
                const { data: options, error: optionsError } = await supabase
                    .from("quiz_options")
                    .select("*")
                    .eq("question_id", question.id)
                    .order("order", { ascending: true });

                if (optionsError) {
                    console.error("Error fetching quiz options:", optionsError);
                    return { success: false, error: `${optionsError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
                }

                questionsWithOptions.push({
                    ...question,
                    options: options ?? [],
                });
            }

            quizzesWithQuestions.push({
                ...quiz,
                questions: questionsWithOptions,
            });
        }

        return { success: true, quizzes: quizzesWithQuestions };
    } catch (error) {
        console.error("Error in fetchQuizzesByModule:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al obtener quizzes";
        return { success: false, error: message };
    }
}

/**
 * Elimina un quiz por id. CASCADE en la base de datos se encarga de
 * eliminar las quiz_questions y quiz_options asociadas.
 * También elimina el registro asociado en course_lessons (lesson_type="quiz").
 */
export async function deleteQuiz(quizId: string): Promise<DeleteQuizResult> {
    try {
        const supabase = createProductionClient();

        // 1. Fetch the quiz's lesson_id before deletion
        const { data: quizData, error: fetchError } = await supabase
            .from("quizzes")
            .select("lesson_id")
            .eq("id", quizId)
            .single();

        if (fetchError) {
            console.error("Error fetching quiz before deletion:", fetchError);
            return { success: false, error: `${fetchError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
        }

        // 2. Delete the quiz (CASCADE handles quiz_questions and quiz_options)
        const { error } = await supabase
            .from("quizzes")
            .delete()
            .eq("id", quizId);

        if (error) {
            console.error("Error deleting quiz:", error);
            return { success: false, error: `${error.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
        }

        // 3. Delete the associated course_lessons record (safety: only quiz-type lessons)
        if (quizData?.lesson_id) {
            const { error: lessonDeleteError } = await supabase
                .from("course_lessons")
                .delete()
                .eq("id", quizData.lesson_id)
                .eq("lesson_type", "quiz"); // Safety: never accidentally delete a video lesson

            if (lessonDeleteError) {
                console.error("Warning: quiz deleted but course_lessons cleanup failed:", lessonDeleteError);
                // Don't fail the whole operation — the quiz is already deleted
            }
        }

        return { success: true };
    } catch (error) {
        console.error("Error in deleteQuiz:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al eliminar el quiz";
        return { success: false, error: message };
    }
}

/**
 * Actualiza campos editables de un quiz en la tabla quizzes.
 * El trigger de updated_at se encarga del timestamp.
 */
export async function updateQuiz(
    quizId: string,
    updates: Partial<QuizUpdate>
): Promise<UpdateQuizResult> {
    try {
        const supabase = createProductionClient();

        const { error } = await supabase
            .from("quizzes")
            .update(updates)
            .eq("id", quizId);

        if (error) {
            console.error("Error updating quiz:", error);
            return { success: false, error: `${error.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
        }

        return { success: true };
    } catch (error) {
        console.error("Error in updateQuiz:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al actualizar el quiz";
        return { success: false, error: message };
    }
}

/**
 * Actualiza una pregunta y sus opciones.
 * Actualiza quiz_questions y luego cada opción en quiz_options.
 */
export async function updateQuestion(
    questionId: string,
    updates: QuestionUpdate
): Promise<UpdateQuestionResult> {
    try {
        const supabase = createProductionClient();

        // 1. UPDATE quiz_questions
        const { error: questionError } = await supabase
            .from("quiz_questions")
            .update({
                question_text: updates.question_text,
                question_type: updates.question_type,
                points: updates.points,
            })
            .eq("id", questionId);

        if (questionError) {
            console.error("Error updating quiz question:", questionError);
            return { success: false, error: `${questionError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
        }

        // 2. UPDATE each option in quiz_options
        for (const option of updates.options) {
            const { error: optionError } = await supabase
                .from("quiz_options")
                .update({
                    option_text: option.option_text,
                    is_correct: option.is_correct,
                    explanation: option.explanation,
                })
                .eq("id", option.id);

            if (optionError) {
                console.error("Error updating quiz option:", optionError);
                return { success: false, error: `${optionError.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
            }
        }

        return { success: true };
    } catch (error) {
        console.error("Error in updateQuestion:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al actualizar la pregunta";
        return { success: false, error: message };
    }
}

/**
 * Elimina una pregunta individual. CASCADE en la base de datos se encarga
 * de eliminar las quiz_options asociadas.
 */
export async function deleteQuestion(
    questionId: string
): Promise<DeleteQuestionResult> {
    try {
        const supabase = createProductionClient();

        const { error } = await supabase
            .from("quiz_questions")
            .delete()
            .eq("id", questionId);

        if (error) {
            console.error("Error deleting quiz question:", error);
            return { success: false, error: `${error.message}. Verifica que las tablas de quizzes existan en la base de datos de producción.` };
        }

        return { success: true };
    } catch (error) {
        console.error("Error in deleteQuestion:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al eliminar la pregunta";
        return { success: false, error: message };
    }
}

/**
 * Agrega una nueva pregunta (con sus opciones) a un quiz existente.
 * Calcula automáticamente el siguiente orden basándose en las preguntas existentes.
 */
export async function addQuestion(
    quizId: string,
    questionData: {
        question_text: string;
        question_type: "multiple_choice" | "true_false";
        points: number;
        options: Array<{
            option_text: string;
            is_correct: boolean;
            order: number;
            explanation: string | null;
        }>;
    }
): Promise<AddQuestionResult> {
    try {
        const supabase = createProductionClient();

        // 1. Get next order value
        const { data: lastQuestion } = await supabase
            .from("quiz_questions")
            .select("order")
            .eq("quiz_id", quizId)
            .order("order", { ascending: false })
            .limit(1)
            .single();

        const nextOrder = (lastQuestion?.order ?? -1) + 1;

        // 2. Insert the question
        const { data: questionRow, error: questionError } = await supabase
            .from("quiz_questions")
            .insert([{
                quiz_id: quizId,
                question_text: questionData.question_text,
                question_type: questionData.question_type,
                points: questionData.points,
                order: nextOrder,
            }])
            .select("id")
            .single();

        if (questionError || !questionRow) {
            console.error("Error inserting new question:", questionError);
            return { success: false, error: `Error al agregar la pregunta: ${questionError?.message ?? "desconocido"}` };
        }

        const questionId = questionRow.id;

        // 3. Insert options
        if (questionData.options.length > 0) {
            const optionsToInsert = questionData.options.map((opt) => ({
                question_id: questionId,
                option_text: opt.option_text,
                is_correct: opt.is_correct,
                order: opt.order,
                explanation: opt.explanation,
            }));

            const { data: insertedOptions, error: optionsError } = await supabase
                .from("quiz_options")
                .insert(optionsToInsert)
                .select("id, order");

            if (optionsError) {
                console.error("Error inserting question options:", optionsError);
                return { success: false, error: `Error al agregar las opciones: ${optionsError.message}` };
            }

            return {
                success: true,
                question: {
                    id: questionId,
                    options: (insertedOptions ?? []).map((o) => ({ id: o.id, order: o.order })),
                },
            };
        }

        return {
            success: true,
            question: { id: questionId, options: [] },
        };
    } catch (error) {
        console.error("Error in addQuestion:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al agregar la pregunta";
        return { success: false, error: message };
    }
}
