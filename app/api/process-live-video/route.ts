import { NextRequest, NextResponse } from "next/server";
import { transcribeVideo } from "@/lib/services/transcribe";
import { generateAIContent } from "@/lib/services/ai-content";

export const dynamic = "force-dynamic";
// Videos de ~1h pueden tardar 1h+ en transcribir; mismo criterio que cursos. Self-hosted: 2h. Vercel Pro: máx ~800s por plan.
export const maxDuration = 7200; // 2 horas

/**
 * POST /api/process-live-video
 *
 * Flujo para "Procesar video" en el modal Subir nuevo en vivo:
 * 1. Obtiene la URL del video desde Mux (el servicio Whisper descarga en temporal).
 * 2. Transcribe el audio con Whisper (descarga → temp → transcribe → borra temp).
 * 3. Con la transcripción, un LLM propone título, descripción y resumen en Markdown.
 *
 * Body: { mux_asset_id: string }
 * Response: { transcription, title, description, resumen }
 */
export async function POST(request: NextRequest) {
    try {
        const { mux_asset_id: muxAssetId } = await request.json() as { mux_asset_id?: string };

        if (!muxAssetId || typeof muxAssetId !== "string") {
            return NextResponse.json(
                { error: "mux_asset_id es requerido" },
                { status: 400 }
            );
        }

        const assetId = muxAssetId.trim();
        console.log("[process-live-video] Iniciando: descarga temporal → transcribir → proponer con LLM");

        // 1. Transcribir (el servicio Whisper descarga el video a temporal, transcribe y elimina)
        const txResult = await transcribeVideo(assetId);

        if (txResult.error || !txResult.transcription) {
            return NextResponse.json(
                {
                    error: txResult.error || "No se pudo obtener la transcripción",
                    details: txResult.details,
                },
                { status: 502 }
            );
        }

        const transcription = txResult.transcription;
        if (transcription.length < 50) {
            return NextResponse.json(
                { error: "La transcripción es demasiado corta para generar metadatos." },
                { status: 400 }
            );
        }

        console.log("[process-live-video] Transcripción OK, generando título, descripción y resumen con LLM");

        // 2. Proponer título, descripción y resumen (Markdown) con LLM
        const [title, description, resumen] = await Promise.all([
            generateAIContent(transcription, "title", "", "live"),
            generateAIContent(transcription, "description", "", "live"),
            generateAIContent(transcription, "resumen", "", "live"),
        ]);

        return NextResponse.json({
            transcription,
            title: title || "",
            description: description || "",
            resumen: resumen || "",
        });
    } catch (err) {
        console.error("[process-live-video]", err);
        const message = err instanceof Error ? err.message : "Error al procesar el video";
        return NextResponse.json(
            { error: message },
            { status: 500 }
        );
    }
}
