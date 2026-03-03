import { createClient } from "@/lib/supabase/server";
import Mux from "@mux/mux-node";
import { NextResponse } from "next/server";

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

/**
 * Lists all Mux assets by iterating through paginated results.
 */
async function listAllMuxAssets() {
    const all: Array<{
        id: string;
        playback_ids?: Array<{ id: string }>;
        passthrough?: string;
        created_at?: string;
    }> = [];
    for await (const asset of mux.video.assets.list({ limit: 100 })) {
        all.push(asset);
    }
    return all;
}

/**
 * POST: Sync Mux assets into media table.
 * Creates a media row for each Mux asset that does not already exist (by mux_asset_id).
 */
export async function POST() {
    try {
        if (!process.env.MUX_TOKEN_ID || !process.env.MUX_TOKEN_SECRET) {
            return NextResponse.json(
                { error: "Mux no configurado (MUX_TOKEN_ID / MUX_TOKEN_SECRET)" },
                { status: 500 }
            );
        }

        const supabase = await createClient();

        // 1. All mux_asset_id already in media
        const { data: existing } = await supabase
            .from("media")
            .select("mux_asset_id")
            .not("mux_asset_id", "is", null)
            .limit(10000);

        const existingIds = new Set((existing || []).map((r: { mux_asset_id: string }) => r.mux_asset_id));

        // 2. All assets from Mux
        const muxAssets = await listAllMuxAssets();
        const toInsert = muxAssets.filter((a) => !existingIds.has(a.id));

        if (toInsert.length === 0) {
            return NextResponse.json({
                ok: true,
                created: 0,
                message: "No hay assets en Mux sin registrar en la galería.",
            });
        }

        // 3. Insert new rows
        const rows = toInsert.map((asset) => {
            const playbackId = asset.playback_ids?.[0]?.id ?? null;
            const title =
                (asset.passthrough && String(asset.passthrough).trim()) ||
                (asset.created_at
                    ? `Video ${new Date(asset.created_at).toLocaleDateString("es")}`
                    : `Video ${asset.id.slice(0, 8)}`);
            return {
                title,
                mux_asset_id: asset.id,
                mux_playback_id: playbackId,
            };
        });

        const { data: inserted, error } = await supabase
            .from("media")
            .insert(rows)
            .select("id, title, mux_asset_id");

        if (error) {
            console.error("[sync-mux-media] Insert error:", error);
            return NextResponse.json(
                { error: "Error al insertar en media", details: error.message },
                { status: 500 }
            );
        }

        return NextResponse.json({
            ok: true,
            created: inserted?.length ?? rows.length,
            message: `Se importaron ${inserted?.length ?? rows.length} video(s) desde Mux.`,
            ids: inserted?.map((r: { id: string }) => r.id) ?? [],
        });
    } catch (err) {
        console.error("[sync-mux-media]", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Error al sincronizar con Mux" },
            { status: 500 }
        );
    }
}
