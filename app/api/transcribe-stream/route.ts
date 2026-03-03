import { createClient } from "@/lib/supabase/server";
import { createProductionClient } from "@/lib/supabase/production-client";
import Mux from "@mux/mux-node";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
// Lives/cursos largos: transcripción por streaming puede tardar 1h+
export const maxDuration = 7200; // 2 horas

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

const WHISPER_SERVICE_URL = process.env.WHISPER_SERVICE_URL || "http://localhost:8000";

export async function POST(request: NextRequest) {
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
        async start(controller) {
            const send = (data: object) => {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
            };

            try {
                const { videoId, table = "media" } = await request.json();

                if (!videoId) {
                    send({ type: "error", message: "Missing videoId" });
                    controller.close();
                    return;
                }

                const allowedTables = ["media", "course_lessons"];
                if (!allowedTables.includes(table)) {
                    send({ type: "error", message: "Invalid table" });
                    controller.close();
                    return;
                }

                send({ type: "status", message: "Obteniendo información del video...", progress: 0 });

                let supabase;
                if (table === "course_lessons") {
                    supabase = createProductionClient();
                } else {
                    supabase = await createClient();
                }

                // 1. Obtener mux_asset_id
                const { data: video, error: fetchError } = await supabase
                    .from(table)
                    .select("id, mux_asset_id")
                    .eq("id", videoId)
                    .single();

                if (fetchError || !video?.mux_asset_id) {
                    send({ type: "error", message: "Video o Asset ID no encontrado" });
                    controller.close();
                    return;
                }

                send({ type: "status", message: "Verificando video en Mux...", progress: 2 });

                // 2. Obtener URL de descarga desde Mux (con polling para master access)
                let asset = await mux.video.assets.retrieve(video.mux_asset_id);
                console.log(`[transcribe-stream] Asset ${video.mux_asset_id} master status: ${asset.master?.status ?? 'undefined'}, master url: ${asset.master?.url ? 'present' : 'missing'}`);

                // Si master no está listo, habilitar acceso temporal y esperar
                if (asset.master?.status !== "ready") {
                    if (asset.master?.status !== "preparing") {
                        console.log(`[transcribe-stream] Enabling temporary master access for asset ${video.mux_asset_id}`);
                        await mux.video.assets.updateMasterAccess(video.mux_asset_id, {
                            master_access: "temporary",
                        });
                    }

                    send({ type: "status", message: "Preparando video para descarga (esto puede tardar 1-3 min)...", progress: 3 });

                    // Polling: esperar hasta 3 minutos (36 intentos x 5s)
                    let masterReady = false;
                    for (let attempt = 0; attempt < 36; attempt++) {
                        await new Promise(r => setTimeout(r, 5000));
                        asset = await mux.video.assets.retrieve(video.mux_asset_id);
                        console.log(`[transcribe-stream] Polling master status (attempt ${attempt + 1}): ${asset.master?.status ?? 'undefined'}`);

                        if (asset.master?.status === "ready") {
                            masterReady = true;
                            break;
                        }

                        if (attempt % 3 === 0) {
                            send({ type: "status", message: `Preparando video para descarga... (${(attempt + 1) * 5}s)`, progress: 3 });
                        }
                    }

                    if (!masterReady) {
                        console.error(`[transcribe-stream] Master access timeout for asset ${video.mux_asset_id}`);
                        send({ type: "error", message: "El video no pudo prepararse para descarga después de 3 minutos. Intenta de nuevo." });
                        controller.close();
                        return;
                    }
                }

                const videoUrl = asset.master?.url;
                console.log(`[transcribe-stream] Master URL: ${videoUrl ? videoUrl.substring(0, 80) + '...' : 'MISSING'}`);

                if (!videoUrl) {
                    send({ type: "error", message: "No se pudo obtener la URL de descarga del video desde Mux" });
                    controller.close();
                    return;
                }

                send({ type: "status", message: "Transcribiendo con IA (workers paralelos)...", progress: 5 });

                // 3. Llamar al endpoint /transcribe (workers paralelos) de Whisper
                const whisperUrl = `${WHISPER_SERVICE_URL}/transcribe`;
                console.log(`[transcribe-stream] Calling ${whisperUrl} with video URL (${videoUrl.substring(0, 60)}...)`);

                let transcription = "";

                try {
                    const whisperRes = await fetch(whisperUrl, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ video_url: videoUrl }),
                        signal: AbortSignal.timeout(2 * 60 * 60 * 1000), // 2 horas timeout
                    });

                    if (!whisperRes.ok) {
                        const errorText = await whisperRes.text();
                        console.error(`[transcribe-stream] Whisper returned ${whisperRes.status}: ${errorText}`);
                        send({ type: "error", message: `Error del servicio de transcripción (${whisperRes.status})` });
                        controller.close();
                        return;
                    }

                    const whisperData = await whisperRes.json() as { transcription: string; success: boolean };
                    transcription = whisperData.transcription || "";
                    console.log(`[transcribe-stream] Whisper /transcribe completed: ${transcription.length} chars`);

                } catch (whisperErr) {
                    const errMsg = whisperErr instanceof Error ? whisperErr.message : "Error conectando con Whisper";
                    console.error("[transcribe-stream] Whisper connection failed:", errMsg);
                    send({ type: "error", message: errMsg });
                    controller.close();
                    return;
                }

                send({ type: "status", message: "Transcripción completada. Guardando...", progress: 90 });

                // Si no recibimos transcripción, avisar
                if (!transcription) {
                    console.warn("[transcribe-stream] Whisper returned empty transcription");
                }

                // 4a. Guardar transcripción en course_lessons (producción) si es tabla course_lessons
                if (transcription && table === "course_lessons") {
                    const { error: updateError } = await supabase
                        .from("course_lessons")
                        .update({ transcription })
                        .eq("id", videoId);

                    if (updateError) {
                        console.error("[transcribe-stream] DB Update Error (course_lessons):", updateError);
                        send({ type: "warning", message: "Transcripción generada pero no se pudo guardar en course_lessons" });
                    }
                }

                // 4b. Guardar transcripción en DB si es tabla media
                if (transcription && table === "media") {
                    const { error: updateError } = await supabase
                        .from(table)
                        .update({ transcription })
                        .eq("id", videoId);

                    if (updateError) {
                        console.error("[transcribe-stream] DB Update Error:", updateError);
                        send({ type: "warning", message: "Transcripción generada pero no se pudo guardar en DB" });
                    }
                }

                console.log(`[transcribe-stream] Sending finished event with ${transcription.length} chars`);
                send({ type: "finished", transcription, progress: 100 });

            } catch (err) {
                console.error("[transcribe-stream] Error:", err);
                send({ type: "error", message: err instanceof Error ? err.message : "Error interno" });
            } finally {
                controller.close();
            }
        }
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    });
}
