import { generateAIContent, type ContentKind } from "@/lib/services/ai-content";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { transcription, field, currentContent, contentKind } = body as {
            transcription?: string;
            field?: string;
            currentContent?: string;
            contentKind?: ContentKind;
        };

        if (!process.env.OPENAI_API_KEY) {
            return NextResponse.json(
                { error: "La API Key de OpenAI no está configurada." },
                { status: 500 }
            );
        }

        if (!transcription) {
            return NextResponse.json(
                { error: "Se requiere la transcripción para generar contenido." },
                { status: 400 }
            );
        }

        const kind: ContentKind = contentKind === "live" ? "live" : "course";
        const validField = field === "title" || field === "description" || field === "resumen" || field === "questions_answers";
        if (!validField) {
            return NextResponse.json({ error: "Campo no válido" }, { status: 400 });
        }

        console.log(`[generate] field=${field}, contentKind=${kind}`);

        const result = await generateAIContent(
            transcription,
            field as "title" | "description" | "resumen" | "questions_answers",
            currentContent ?? "",
            kind
        );

        return NextResponse.json({ result: result || "" });

    } catch (error: unknown) {
        console.error("OpenAI Error:", error);
        // Log more details if available
        if (error && typeof error === 'object' && 'code' in error) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            console.error("OpenAI Error Code:", (error as any).code);
        }

        const message = error instanceof Error ? error.message : "Unknown error";
        return NextResponse.json(
            { error: "Error al generar contenido con IA", details: message },
            { status: 500 }
        );
    }
}
