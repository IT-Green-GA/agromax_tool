import { createClient } from "@/lib/supabase/server";
import Mux from "@mux/mux-node";
import { NextRequest, NextResponse } from "next/server";

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

export async function POST(request: NextRequest) {
    try {
        const { videoId, muxAssetId } = await request.json();

        let assetId: string | null = null;

        if (muxAssetId) {
            // Direct Mux asset ID (e.g. from production lessons / Cursos)
            assetId = muxAssetId;
        } else if (videoId) {
            const supabase = await createClient();
            const { data: video, error } = await supabase
                .from("media")
                .select("mux_asset_id")
                .eq("id", videoId)
                .single();

            if (error || !video || !video.mux_asset_id) {
                return NextResponse.json({ error: "Video/Asset ID not found" }, { status: 404 });
            }
            assetId = video.mux_asset_id;
        }

        if (!assetId) {
            return NextResponse.json({ error: "Missing videoId or muxAssetId" }, { status: 400 });
        }

        // 2. Retrieve Asset details from Mux
        const asset = await mux.video.assets.retrieve(assetId);

        // 3. Check Master Access status
        if (asset.master?.status === "ready") {
            // 4. If ready, return the signed URL (or simple URL if not protected, but signed is safer)
            // The user requested: "Devuelve la { url: '...' } firmada de Mux"
            // Assuming default expiration behavior or creating a signed URL if required.
            // If master access is temporary, the URL is usually just accessible.
            return NextResponse.json({ url: asset.master.url, status: "ready" });
        } else {
            // 4. If not ready, update master_access to temporary
            if (asset.master?.status !== "preparing") {
                await mux.video.assets.updateMasterAccess(assetId, {
                    master_access: "temporary",
                });
            }
            return NextResponse.json({ status: "processing" }, { status: 202 });
        }

    } catch (err: any) {
        console.error("Mux API Error:", err);
        return NextResponse.json({ error: "Internal Server Error", details: err.message }, { status: 500 });
    }
}
