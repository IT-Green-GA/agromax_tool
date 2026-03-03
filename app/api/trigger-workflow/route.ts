import { NextRequest, NextResponse } from "next/server";
import Mux from "@mux/mux-node";
import { transcribeVideo, type TranscriptionResult } from "@/lib/services/transcribe";
import { generateAIContent } from "@/lib/services/ai-content";

export const dynamic = "force-dynamic";
// Videos largos: transcripción puede tardar 15–30+ min. Aumentar en Vercel si hace falta (máx según plan).
export const maxDuration = 7200; // 2 horas (transcripción de videos largos)

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

export async function POST(request: NextRequest) {
    const encoder = new TextEncoder();

    // STREAMING RESPONSE
    const stream = new ReadableStream({
        async start(controller) {
            const log = (msg: string, type: "INFO" | "SUCCESS" | "ERROR" = "INFO") => {
                const prefix = type === "INFO" ? "" : `${type}:`;
                controller.enqueue(encoder.encode(`${prefix}${msg}\n`));
            };
            const step = (index: number) => {
                controller.enqueue(encoder.encode(`STEP:${index}\n`));
            }

            try {
                const { uploadId, filename } = await request.json();

                if (!uploadId) throw new Error("Missing uploadId");

                step(1); // Proceeding to processing
                log("Verificando estado del archivo en Mux...");

                // 1. Get Asset ID from Upload ID
                let assetId: string | undefined;
                let attempts = 0;
                while (!assetId && attempts < 20) {
                    const updatedUpload = await mux.video.uploads.retrieve(uploadId);
                    if (updatedUpload.asset_id) {
                        assetId = updatedUpload.asset_id;
                    } else {
                        await new Promise(r => setTimeout(r, 2000));
                        attempts++;
                    }
                }

                if (!assetId) throw new Error("Tiempo de espera agotado obteniendo Asset ID");

                log(`Asset identificado: ${assetId}. Esperando que Mux prepare el video...`);

                // 2. Wait for READY status (and Master Ready)
                let ready = false;
                attempts = 0;
                // Wait up to 5 mins
                while (!ready && attempts < 150) {
                    const asset = await mux.video.assets.retrieve(assetId);

                    // We need Master Ready for Whisper download
                    if (asset.status === "ready" && asset.master?.status === "ready") {
                        ready = true;
                    } else {
                        await new Promise(r => setTimeout(r, 2000));
                        attempts++;
                        if (attempts % 10 === 0) log("...procesando video en Mux...");
                    }
                }

                if (!ready) {
                    log("Advertencia: El master del video no está listo. La transcripción podría fallar.");
                } else {
                    log("Video y Master listos.", "SUCCESS");
                }

                // Get Playback ID (prefer signed policy for security)
                const assetForPlayback = await mux.video.assets.retrieve(assetId);
                const signedPb = assetForPlayback.playback_ids?.find(pb => pb.policy === 'signed');
                const playbackId = signedPb?.id || assetForPlayback.playback_ids?.[0]?.id;
                log(`Playback ID obtenido: ${playbackId || 'Ninguno'}`);

                // 4. Transcribe with keep-alive heartbeats
                step(2);
                log("Iniciando transcripción con Whisper...");

                // Crear una promesa para la transcripción con heartbeats
                const transcribeWithHeartbeat = async (): Promise<TranscriptionResult> => {
                    // Heartbeat cada 10 segundos para mantener la conexión viva
                    const heartbeatInterval = setInterval(() => {
                        log("...transcribiendo (videos largos tardan varios minutos)...");
                    }, 10000);

                    try {
                        const result = await transcribeVideo(assetId);
                        return result;
                    } finally {
                        clearInterval(heartbeatInterval);
                    }
                };

                const txResult = await transcribeWithHeartbeat();

                if (txResult.error) {
                    throw new Error(`Fallo Whisper: ${txResult.error}`);
                }

                const transcription = txResult.transcription;
                log("Transcripción completada.", "SUCCESS");

                // 5. AI Generation
                step(3);
                log("Generando metadatos inteligentes...");

                const [title, desc, resumen] = await Promise.all([
                    generateAIContent(transcription, "title", "", "course"),
                    generateAIContent(transcription, "description", "", "course"),
                    generateAIContent(transcription, "resumen", "", "course"),
                ]);

                log("Contenido IA generado.", "SUCCESS");

                if (title) {
                    try {
                        await mux.video.assets.update(assetId, { meta: { title } });
                        log('Titulo actualizado en Mux.');
                    } catch (e) {
                        log('Advertencia: No se pudo actualizar titulo en Mux: ' + (e instanceof Error ? e.message : String(e)), 'ERROR');
                    }
                }

                // Emit processed data before STEP:4
                const durationMinutes = assetForPlayback.duration 
                    ? Math.round(assetForPlayback.duration / 60) 
                    : null;

                controller.enqueue(encoder.encode('RESULT:' + JSON.stringify({
                    asset_id: assetId,
                    playback_id: playbackId,
                    title,
                    description: desc,
                    resumen,
                    transcription,
                    duration: durationMinutes,
                }) + '\n'));

                step(4);
                log("¡Proceso completado!", "SUCCESS");

            } catch (err: unknown) {
                console.error("Workflow Error:", err);
                const msg = err instanceof Error ? err.message : "Error desconocido";
                log(msg, "ERROR");
            } finally {
                controller.close();
            }
        }
    });

    return new NextResponse(stream, {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
}
