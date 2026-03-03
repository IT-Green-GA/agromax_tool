"use server";

import { createClient } from "@/lib/supabase/server";
import { createProductionClient } from "@/lib/supabase/production-client";
import { revalidatePath } from "next/cache";

export async function publishVideo(video: any) {
    const supabase = createProductionClient();

    try {
        const { error } = await supabase
            .from("past_livestreams")
            .insert([{
                title: video.title,
                description: video.description,
                mux_playback_id: video.mux_playback_id,
                live_date: video.live_date,
                duration_minutes: video.duration_minutes,
                livestream_config_id: video.live_stream_config_id,
                resumen: video.resumen,
                questions_answers: video.questions_answers,
                created_at: video.created_at,
            }]);

        if (error) throw error;

        revalidatePath("/content");
        return { success: true };
    } catch (error: any) {
        console.error("Error publishing video:", error);
        return { success: false, error: error.message };
    }
}

export async function unpublishVideo(videoId: string) {
    const supabase = createProductionClient();

    try {
        const { error } = await supabase
            .from("past_livestreams")
            .delete()
            .eq("id", videoId);

        if (error) throw error;

        revalidatePath("/content");
        return { success: true };
    } catch (error: any) {
        console.error("Error unpublishing video:", error);
        return { success: false, error: error.message };
    }
}

/** Payload to insert a new past livestream (en vivo) into production AGROMAX DB. */
export type PublishNewLivePayload = {
    title: string;
    description: string | null;
    resumen: string | null;
    questions_answers: string | null;
    transcription: string | null;
    live_date: string; // ISO string
    duration_minutes: number;
    mux_playback_id: string;
};

export async function publishNewLive(payload: PublishNewLivePayload) {
    const supabase = createProductionClient();

    try {
        const { error } = await supabase
            .from("past_livestreams")
            .insert([{
                title: payload.title,
                description: payload.description,
                resumen: payload.resumen,
                questions_answers: payload.questions_answers ?? null,
                transcription: payload.transcription ?? null,
                live_date: payload.live_date,
                duration_minutes: payload.duration_minutes,
                mux_playback_id: payload.mux_playback_id,
                livestream_config_id: null,
            }]);

        if (error) throw error;

        revalidatePath("/content");
        return { success: true };
    } catch (error: any) {
        console.error("Error publishing new live:", error);
        return { success: false, error: error.message };
    }
}
export type UpdateMediaPayload = {
    title?: string;
    description?: string | null;
    resumen?: string | null;
    questions_answers?: string | null;
    transcription?: string | null;
    live_date?: string | null;
    duration_minutes?: number | null;
};

export async function updateMedia(id: string, data: UpdateMediaPayload) {
    const supabase = await createClient();

    try {
        const { error } = await supabase
            .from("media")
            .update(data)
            .eq("id", id);

        if (error) throw error;

        revalidatePath("/content");
        return { success: true };
    } catch (error: any) {
        console.error("Error updating media:", error);
        return { success: false, error: error.message };
    }
}

export type UpsertMediaPayload = UpdateMediaPayload & {
    mux_asset_id?: string;
    mux_playback_id?: string;
};

export async function upsertMedia(id: string | null, data: UpsertMediaPayload) {
    const supabase = await createClient();
    console.log("Serverside upsertMedia called with:", { id, data });

    try {
        if (id) {
            // Update existing
            const { error, data: updated } = await supabase
                .from("media")
                .update(data)
                .eq("id", id)
                .select(); // Select to see what was actually returned

            if (error) {
                console.error("Supabase UPDATE error:", error);
                throw error;
            }
            console.log("Supabase UPDATE success, returned:", updated);
            revalidatePath("/content");
            return { success: true, id };
        } else {
            // Insert new (from Mux asset)
            if (!data.mux_asset_id) throw new Error("mux_asset_id required for new media");

            const { data: inserted, error } = await supabase
                .from("media")
                .insert([data])
                .select("id")
                .single();

            if (error) {
                console.error("Supabase INSERT error:", error);
                throw error;
            }
            console.log("Supabase INSERT success, returned ID:", inserted.id);
            revalidatePath("/content");
            return { success: true, id: inserted.id };
        }
    } catch (error: any) {
        console.error("Error upserting media:", error);
        return { success: false, error: error.message };
    }
}
