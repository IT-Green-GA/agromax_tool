
import { NextRequest, NextResponse } from "next/server";
import { runSlideWorkflow, validateSlides } from "@/lib/agents/agromax-slides";

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { idea_title, idea_caption, post_type, narrative_type, transcription_context } = body;

        if (!idea_title || !idea_caption) {
            return NextResponse.json(
                { error: "Los campos 'idea_title' e 'idea_caption' son requeridos." },
                { status: 400 }
            );
        }

        // Ensure we use the AGENT key if the standard one isn't set, or override
        if (process.env.OPENAI_API_KEY_AGENT) {
            process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY_AGENT;
        } else if (!process.env.OPENAI_API_KEY) {
            console.warn("API Route: No OPENAI_API_KEY or OPENAI_API_KEY_AGENT found.");
        }

        const output = await runSlideWorkflow({
            idea_title,
            idea_caption,
            post_type: post_type || 'carrusel',
            narrative_type: narrative_type || undefined,
            transcription_context: transcription_context || undefined,
        });

        if (output.slides && !validateSlides(output.slides)) {
            console.warn('[generate-slides] Slides validation warning: some fields may be missing or malformed');
        }

        return NextResponse.json(output);
    } catch (error: any) {
        console.error("Error en /api/generate-slides:", error);
        return NextResponse.json(
            { error: error.message || "Error interno del servidor." },
            { status: 500 }
        );
    }
}
