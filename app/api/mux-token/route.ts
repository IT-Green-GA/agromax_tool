import { NextRequest, NextResponse } from "next/server";
import { signMuxPlaybackId } from "@/lib/mux-token";
import Mux from "@mux/mux-node";

/**
 * Genera un token JWT firmado para Mux (playback o thumbnail).
 * POST body: { playbackId: string, type?: "video" | "thumbnail" | "gif" | "storyboard" }
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { playbackId, type = "video" } = body as {
            playbackId?: string;
            type?: "video" | "thumbnail" | "gif" | "storyboard";
        };

        if (!playbackId) {
            return NextResponse.json(
                { error: "playbackId es requerido" },
                { status: 400 }
            );
        }



        // Initialize Mux to check policy
        const mux = new Mux({
            tokenId: process.env.MUX_TOKEN_ID,
            tokenSecret: process.env.MUX_TOKEN_SECRET,
        });

        // Check if the playback ID is public or signed
        let isPublic = false;
        try {
            const pbData = await mux.video.playbackIds.retrieve(playbackId);
            if (pbData.policy === 'public') {
                isPublic = true;
            }
        } catch (e) {
            console.warn(`[mux-token] Failed to lookup policy for ${playbackId}, assuming signed or let logic fail naturally.`);
        }

        // If public, don't sign
        if (isPublic) {
            return NextResponse.json({
                token: null,
                playbackId,
                type,
                policy: 'public'
            });
        }

        // Use the shared SDK-based signing function
        const token = await signMuxPlaybackId(playbackId, type);

        if (!token) {
            return NextResponse.json(
                { error: "No se pudo generar el token. Verifica MUX_SIGNING_KEY_ID y MUX_SIGNING_KEY_SECRET." },
                { status: 500 }
            );
        }

        // Build signed URLs for image types
        let url = "";
        if (type === "thumbnail") {
            url = `https://image.mux.com/${playbackId}/thumbnail.jpg?token=${token}`;
        } else if (type === "gif") {
            url = `https://image.mux.com/${playbackId}/animated.gif?token=${token}`;
        } else if (type === "storyboard") {
            url = `https://image.mux.com/${playbackId}/storyboard.vtt?token=${token}`;
        }

        return NextResponse.json({
            token,
            playbackId,
            type,
            url: url || undefined,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : "Error desconocido";
        console.error("[mux-token] Error:", err);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
