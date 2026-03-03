
import { NextRequest, NextResponse } from "next/server";
import { runWorkflow } from "@/lib/agents/agromax";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { prompt, num_ideas, transcription_context } = body;

        if (!prompt) {
            return NextResponse.json(
                { error: "El campo 'prompt' es requerido." },
                { status: 400 }
            );
        }

        // Ensure we use the AGENT key if the standard one isn't set, or override
        if (process.env.OPENAI_API_KEY_AGENT) {
            process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY_AGENT;
        } else if (!process.env.OPENAI_API_KEY) {
            console.warn("API Route: No OPENAI_API_KEY or OPENAI_API_KEY_AGENT found.");
        }

        // 1. Obtener temas similares para excluir (Semantic Search)
        // Saltar si se usa transcripcion: la fuente es exclusivamente la transcripcion
        let excludedTopics: string[] = [];
        if (!transcription_context) {
            try {
                // Importar dinámicamente o usar la función importada arriba si es posible
                // Al ser route handler, podemos importar server actions directamente?
                // Next.js App Router permite importar server actions en route handlers pero 
                // getSimilarIdeas es "use server".
                const { getSimilarIdeas } = await import("@/app/actions/get-existing-ideas");
                excludedTopics = await getSimilarIdeas(prompt);
                if (excludedTopics.length > 0) {
                    console.log(`[API] Excluyendo ${excludedTopics.length} temas similares.`);
                }
            } catch (searchError) {
                console.warn("[API] Error buscando exclusiones (continuando sin filtro):", searchError);
            }
        }

        const output = await runWorkflow({
            input_as_text: prompt,
            avoid_topics: excludedTopics,
            num_ideas: num_ideas || 5,
            transcription_context: transcription_context || undefined,
        });

        return NextResponse.json(output);
    } catch (error: any) {
        console.error("Error en /api/generate-ideas:", error);
        return NextResponse.json(
            { error: error.message || "Error interno del servidor." },
            { status: 500 }
        );
    }
}
