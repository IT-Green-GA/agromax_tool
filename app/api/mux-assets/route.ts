import Mux from "@mux/mux-node";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

export type MuxAssetItem = {
    id: string;
    mux_asset_id: string;
    mux_playback_id: string;
    title: string;
    created_at: string;
    duration: number | null;
};

/**
 * GET: Lista videos directamente desde Mux (sin usar tabla media).
 * Solo assets con status "ready" y con playback_id para thumbnail/reproducción.
 */
export async function GET() {
    try {
        if (!process.env.MUX_TOKEN_ID || !process.env.MUX_TOKEN_SECRET) {
            return NextResponse.json(
                { error: "Mux no configurado (MUX_TOKEN_ID / MUX_TOKEN_SECRET)" },
                { status: 500 }
            );
        }

        const items: MuxAssetItem[] = [];

        for await (const asset of mux.video.assets.list({ limit: 200 })) {
            const playbackId = asset.playback_ids?.[0]?.id;
            if (!playbackId || asset.status !== "ready") continue;

            // Mux devuelve created_at en segundos (Unix), a veces como number o como string "1234567890"
            const rawCreated = asset.created_at;
            let createdIso: string;
            const seconds =
                typeof rawCreated === "number"
                    ? rawCreated
                    : typeof rawCreated === "string" && rawCreated
                        ? (() => {
                            const n = Number(rawCreated);
                            if (!Number.isNaN(n)) return n; // string numérico: "1609869152"
                            const d = new Date(rawCreated);
                            return Number.isNaN(d.getTime()) ? null : d.getTime() / 1000; // ISO string
                        })()
                        : null;
            if (seconds != null) {
                createdIso = new Date(seconds * 1000).toISOString();
            } else {
                createdIso = new Date().toISOString();
            }

            const title =
                (asset.passthrough && String(asset.passthrough).trim()) ||
                `Video ${new Date(createdIso).toLocaleDateString("es-MX")}`;

            items.push({
                id: asset.id,
                mux_asset_id: asset.id,
                mux_playback_id: playbackId,
                title,
                created_at: createdIso,
                duration: typeof asset.duration === "number" ? asset.duration : null,
            });
        }

        // Más recientes primero (orden descendente por fecha de creación)
        items.sort((a, b) => {
            const ta = new Date(a.created_at).getTime();
            const tb = new Date(b.created_at).getTime();
            return tb - ta; // tb > ta => positivo => b antes que a => más reciente primero
        });

        return NextResponse.json({ assets: items });
    } catch (err) {
        console.error("[mux-assets]", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Error al listar videos de Mux" },
            { status: 500 }
        );
    }
}
