import { createClient } from "@/lib/supabase/server";
import { createProductionClient } from "@/lib/supabase/production-client";
import Mux from "@mux/mux-node";
import http from "http";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
// Videos largos (p. ej. lives de 1h): transcripción puede tardar 1h+; mismo criterio que cursos
export const maxDuration = 7200; // 2 horas

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

const WHISPER_SERVICE_URL = process.env.WHISPER_SERVICE_URL || "http://localhost:8000";

// HTTP Agent con keep-alive para conexiones largas
const httpAgent = new http.Agent({
    keepAlive: true,
    keepAliveMsecs: 30000,
    timeout: 2 * 60 * 60 * 1000, // 2 horas
});

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { videoId, table = "media", mux_asset_id: muxAssetIdParam } = body as {
            videoId?: string;
            table?: string;
            mux_asset_id?: string;
        };

        let mux_asset_id: string;

        if (muxAssetIdParam && typeof muxAssetIdParam === "string") {
            // Flujo directo desde Mux (sin tabla media): solo transcribir y devolver texto
            mux_asset_id = muxAssetIdParam.trim();
            console.log(`[transcribe] Request by mux_asset_id: ${mux_asset_id}`);
        } else {
            console.log(`[transcribe] Request received for videoId: ${videoId}, table: ${table}`);

            if (!videoId) {
                return NextResponse.json({ error: "Missing videoId or mux_asset_id" }, { status: 400 });
            }

            const allowedTables = ["media", "course_lessons"];
            if (!allowedTables.includes(table)) {
                return NextResponse.json({ error: "Invalid table" }, { status: 400 });
            }

            let supabase;
            if (table === "course_lessons") {
                supabase = createProductionClient();
                console.log("[transcribe] Using Production Client (Service Role)");
            } else {
                supabase = await createClient();
                console.log("[transcribe] Using Standard User Client");
            }

            const { data: video, error: fetchError } = await supabase
                .from(table)
                .select("id, mux_asset_id")
                .eq("id", videoId)
                .single();

            if (fetchError) {
                console.error(`[transcribe] Fetch error for ${table} / ${videoId}:`, fetchError);
            }

            if (fetchError || !video?.mux_asset_id) {
                return NextResponse.json(
                    { error: "Video o Asset ID no encontrado", details: fetchError },
                    { status: 404 }
                );
            }

            mux_asset_id = video.mux_asset_id;
        }

        // 2. Obtener URL de descarga desde Mux
        const asset = await mux.video.assets.retrieve(mux_asset_id);

        if (asset.master?.status !== "ready") {
            if (asset.master?.status !== "preparing") {
                await mux.video.assets.updateMasterAccess(mux_asset_id, {
                    master_access: "temporary",
                });
            }
            return NextResponse.json(
                { error: "El video aún está procesándose. Intenta de nuevo en unos minutos." },
                { status: 202 }
            );
        }

        const videoUrl = asset.master!.url;
        if (!videoUrl) {
            return NextResponse.json(
                { error: "No se pudo obtener la URL del video" },
                { status: 500 }
            );
        }

        // 3. Llamar al microservicio Whisper usando http.request nativo para mejor control de timeouts
        console.log(`[transcribe] Calling Whisper service at ${WHISPER_SERVICE_URL}/transcribe`);
        const startTime = Date.now();
        
        const whisperResult = await new Promise<{ transcription?: string; error?: string; details?: unknown }>((resolve) => {
            const url = new URL(`${WHISPER_SERVICE_URL}/transcribe`);
            const postData = JSON.stringify({ video_url: videoUrl });
            
            const req = http.request({
                hostname: url.hostname,
                port: url.port || 8000,
                path: url.pathname,
                method: "POST",
                agent: httpAgent,
                headers: {
                    "Content-Type": "application/json",
                    "Content-Length": Buffer.byteLength(postData),
                    "Connection": "keep-alive",
                },
                timeout: 2 * 60 * 60 * 1000, // 2 horas
            }, (res) => {
                let data = "";
                res.on("data", (chunk) => { data += chunk; });
                res.on("end", () => {
                    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                    console.log(`[transcribe] Whisper responded in ${elapsed}s`);
                    try {
                        const json = JSON.parse(data);
                        if (res.statusCode !== 200) {
                            resolve({ 
                                error: json.detail || res.statusMessage,
                                details: json 
                            });
                        } else {
                            resolve({ transcription: json.transcription || "" });
                        }
                    } catch {
                        resolve({ error: `Invalid response: ${data.substring(0, 200)}` });
                    }
                });
            });
            
            req.on("error", (err) => {
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                console.error(`[transcribe] Request error after ${elapsed}s:`, err.message);
                resolve({ error: err.message });
            });
            
            req.on("timeout", () => {
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                console.error(`[transcribe] Request timeout after ${elapsed}s`);
                req.destroy();
                resolve({ error: "Timeout esperando respuesta del servicio Whisper" });
            });
            
            req.write(postData);
            req.end();
        });
        
        if (whisperResult.error) {
            console.error("Whisper service error:", whisperResult.error);
            return NextResponse.json(
                {
                    error: "Error en el servicio de transcripción",
                    details: whisperResult.error,
                },
                { status: 502 }
            );
        }

        const transcription = whisperResult.transcription || "";

        // 4. Guardar transcripción en Supabase solo cuando se usó videoId (flujo con tabla media)
        const useDirectMux = !!muxAssetIdParam;
        if (!useDirectMux && table === "media" && videoId) {
            const supabaseMedia = await createClient();
            const { error: updateError } = await supabaseMedia
                .from(table)
                .update({ transcription })
                .eq("id", videoId);

            if (updateError) {
                console.error(`[transcribe] DB Update Error for ${table} / ${videoId}:`, updateError);
                return NextResponse.json({
                    success: true,
                    warning: "Transcripción generada pero no se pudo guardar en base de datos.",
                    transcription
                });
            }
        } else if (useDirectMux) {
            console.log("[transcribe] mux_asset_id direct: no DB update");
        } else if (table !== "media") {
            console.log(`[transcribe] Skipping DB update for table: ${table} (Read-only mode)`);
        }

        return NextResponse.json({ transcription, success: true });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Error interno";
        console.error("Transcribe API Error:", err);
        return NextResponse.json(
            { error: "Error interno del servidor", details: message },
            { status: 500 }
        );
    }
}
