import { NextResponse } from "next/server";
import { createProductionClient } from "@/lib/supabase/production-client";

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const url = new URL(request.url);
    const videoId = url.searchParams.get("videoId");

    if (!videoId) {
        return NextResponse.json({ error: "videoId is required" }, { status: 400 });
    }

    try {
        const supabase = createProductionClient();

        const { data, error } = await supabase
            .from("course_lessons")
            .select("id, title, description, transcription")
            .eq("id", videoId)
            .single();

        if (error) {
            if (error.code === "PGRST116") {
                // No rows found
                return NextResponse.json({ 
                    transcription: null, 
                    ai_summary: null,
                    message: "No processing result found for this video" 
                });
            }
            console.error("[video-processing-result] Error:", error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({
            transcription: data.transcription,
            video_id: data.id,
            video_title: data.title,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : "Error desconocido";
        console.error("[video-processing-result]", err);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
