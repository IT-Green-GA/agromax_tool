import { NextResponse } from "next/server";
import { createProductionClient } from "@/lib/supabase/production-client";
import Mux from "@mux/mux-node";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 min max

const mux = new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
});

export async function POST() {
    try {
        const supabase = createProductionClient();

        // 1. Get all lessons with mux_asset_id but missing duration
        const { data: lessons, error } = await supabase
            .from("course_lessons")
            .select("id, title, mux_asset_id, duration_minutes")
            .not("mux_asset_id", "is", null)
            .or("duration_minutes.is.null,duration_minutes.eq.0");

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (!lessons || lessons.length === 0) {
            return NextResponse.json({ message: "No hay lecciones con duración faltante", updated: 0 });
        }

        console.log(`[backfill-durations] Found ${lessons.length} lessons with missing duration`);

        const results: { id: string; title: string; duration_minutes: number | null; status: string }[] = [];

        // 2. For each lesson, get duration from Mux and update
        for (const lesson of lessons) {
            try {
                const asset = await mux.video.assets.retrieve(lesson.mux_asset_id!);
                const durationMinutes = asset.duration
                    ? Math.round(asset.duration / 60)
                    : null;

                if (durationMinutes != null && durationMinutes > 0) {
                    const { error: updateError } = await supabase
                        .from("course_lessons")
                        .update({ duration_minutes: durationMinutes })
                        .eq("id", lesson.id);

                    if (updateError) {
                        console.error(`[backfill-durations] Error updating ${lesson.id}:`, updateError);
                        results.push({ id: lesson.id, title: lesson.title, duration_minutes: null, status: "error: " + updateError.message });
                    } else {
                        console.log(`[backfill-durations] Updated ${lesson.title}: ${durationMinutes} min`);
                        results.push({ id: lesson.id, title: lesson.title, duration_minutes: durationMinutes, status: "updated" });
                    }
                } else {
                    results.push({ id: lesson.id, title: lesson.title, duration_minutes: null, status: "skipped: no duration in Mux" });
                }

                // Small delay to avoid Mux rate limits
                await new Promise(r => setTimeout(r, 200));

            } catch (muxErr) {
                const msg = muxErr instanceof Error ? muxErr.message : "Unknown error";
                console.error(`[backfill-durations] Mux error for ${lesson.id}:`, msg);
                results.push({ id: lesson.id, title: lesson.title, duration_minutes: null, status: "error: " + msg });
            }
        }

        const updated = results.filter(r => r.status === "updated").length;
        const errors = results.filter(r => r.status.startsWith("error")).length;

        return NextResponse.json({
            message: `Backfill completado: ${updated} actualizados, ${errors} errores, ${results.length - updated - errors} omitidos`,
            updated,
            errors,
            total: results.length,
            details: results,
        });

    } catch (err) {
        console.error("[backfill-durations] Error:", err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : "Error interno" },
            { status: 500 }
        );
    }
}
