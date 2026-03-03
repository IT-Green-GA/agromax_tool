import Mux from "@mux/mux-node";
import http from "http";

// Shared configuration could go here or env vars
const WHISPER_SERVICE_URL = process.env.WHISPER_SERVICE_URL || "http://localhost:8000";

// HTTP Agent con keep-alive para conexiones largas
const httpAgent = new http.Agent({
    keepAlive: true,
    keepAliveMsecs: 30000, // Ping cada 30s
    timeout: 2 * 60 * 60 * 1000, // 2 horas
});

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

export interface TranscriptionResult {
    transcription: string;
    error?: string;
    details?: unknown;
}

export async function transcribeVideo(muxAssetId: string): Promise<TranscriptionResult> {
    try {
        console.log(`[TranscribeService] Starting transcription for Asset: ${muxAssetId}`);

        // 1. Get download URL from Mux (con reintentos si el master aún se está preparando)
        const POLL_INTERVAL_MS = 25_000; // 25 segundos entre intentos
        const MAX_WAIT_MS = 5 * 60 * 1000; // esperar hasta 5 minutos

        let asset = await mux.video.assets.retrieve(muxAssetId);
        const startWait = Date.now();

        while (!asset.master?.url || asset.master?.status !== "ready") {
            if (asset.master?.status !== "ready" && asset.master?.status !== "preparing") {
                await mux.video.assets.updateMasterAccess(muxAssetId, {
                    master_access: "temporary",
                });
                console.log(`[TranscribeService] Master access requested for ${muxAssetId}`);
            }
            if (Date.now() - startWait >= MAX_WAIT_MS) {
                return {
                    transcription: "",
                    error: "El video aún se está procesando en Mux. Espera unos minutos y vuelve a pulsar «Procesar video».",
                };
            }
            console.log(`[TranscribeService] Master no listo (status=${asset.master?.status}). Reintentando en ${POLL_INTERVAL_MS / 1000}s...`);
            await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
            asset = await mux.video.assets.retrieve(muxAssetId);
        }

        const videoUrl = asset.master?.url;
        if (!videoUrl) {
            return { transcription: "", error: "Master access URL not found" };
        }

        // 2. Call Whisper Service usando http.request nativo para mejor control de timeouts
        console.log(`[TranscribeService] Calling Whisper at ${WHISPER_SERVICE_URL}/transcribe`);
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
                    console.log(`[TranscribeService] Whisper responded in ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
                    try {
                        const json = JSON.parse(data);
                        if (res.statusCode !== 200) {
                            resolve({ 
                                error: `Whisper service failed: ${json.detail || res.statusMessage}`,
                                details: json 
                            });
                        } else {
                            resolve({ transcription: json.transcription || "" });
                        }
                    } catch {
                        resolve({ error: `Invalid response from Whisper: ${data.substring(0, 200)}` });
                    }
                });
            });
            
            req.on("error", (err) => {
                console.error(`[TranscribeService] Request error after ${((Date.now() - startTime) / 1000).toFixed(1)}s:`, err.message);
                resolve({ error: err.message });
            });
            
            req.on("timeout", () => {
                console.error(`[TranscribeService] Request timeout after ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
                req.destroy();
                resolve({ error: "Timeout esperando respuesta del servicio Whisper" });
            });
            
            // Enviar datos
            req.write(postData);
            req.end();
        });
        
        if (whisperResult.error) {
            return {
                transcription: "",
                error: whisperResult.error,
                details: whisperResult.details
            };
        }

        return { transcription: whisperResult.transcription || "" };

    } catch (error: unknown) {
        console.error("[TranscribeService] Error:", error);
        const err = error as Error & { name?: string; cause?: { code?: string }; code?: string };
        const msg = err?.message || "Unknown error";
        const isAbort = err?.name === "AbortError" || msg.includes("abort");
        const isFetchFailed = msg === "fetch failed" || msg.includes("ECONNREFUSED") || err?.cause?.code === "ECONNREFUSED" || err?.code === "ECONNREFUSED";
        let hint = "";
        if (isAbort) {
            hint = " La transcripción de videos largos puede tardar muchos minutos. Si el proceso se corta, puede ser un límite de tiempo del servidor (p. ej. en hosting tipo serverless). Prueba en local o aumenta el tiempo máximo de ejecución.";
        } else if (isFetchFailed) {
            hint = ` No se pudo conectar con el servicio de transcripción (${WHISPER_SERVICE_URL}). Asegúrate de tener el Whisper service en marcha: en la carpeta whisper-service ejecuta "uvicorn main:app --reload --host 0.0.0.0 --port 8000".`;
        }
        return {
            transcription: "",
            error: msg + hint
        };
    }
}
