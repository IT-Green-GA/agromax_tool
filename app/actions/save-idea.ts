"use server";

import { vectorsClient } from "@/lib/supabase/vectors-client";
import OpenAI from "openai";

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY_AGENT || process.env.OPENAI_API_KEY,
});

export async function saveSelectedIdea(title: string, caption: string, post_type: string, slides_json?: string) {
    try {
        console.log(`[saveSelectedIdea] START - Title: "${title}", post_type: "${post_type}"`);
        console.log(`[saveSelectedIdea] Caption length: ${caption.length} chars`);

        // 1. Generar embedding con titulo + caption para mejor calidad semantica
        console.log("[saveSelectedIdea] Generating embedding...");
        const embeddingResponse = await openai.embeddings.create({
            model: "text-embedding-3-small",
            input: title + ' ' + caption,
            encoding_format: "float",
        });

        if (!embeddingResponse.data || embeddingResponse.data.length === 0) {
            console.error("[saveSelectedIdea] Error: No embedding returned from OpenAI");
            return { success: false, error: "OpenAI did not return an embedding" };
        }

        const embedding = embeddingResponse.data[0].embedding;
        console.log(`[saveSelectedIdea] Embedding generated. Length: ${embedding.length} dimensions.`);
        console.log(`[saveSelectedIdea] Embedding sample (first 5):`, embedding.slice(0, 5));

        // 2. Guardar en Supabase Vectors con approach defensivo
        console.log("[saveSelectedIdea] Inserting into Supabase 'ideas_contenido'...");

        // Intento principal: insert con todos los campos (incluyendo post_type y slides_json)
        try {
            const payloadFull = {
                titulo: title,
                contenido: caption,
                post_type: post_type,
                slides_json: slides_json || null,
                embedding: embedding,
            };

            const { data, error } = await vectorsClient
                .from("ideas_contenido")
                .insert(payloadFull)
                .select();

            if (error) {
                throw error;
            }

            console.log("[saveSelectedIdea] Supabase INSERT Success (full payload). Data returned:", data);
            return { success: true, data };

        } catch (insertError: any) {
            // Fallback: insert sin campos nuevos (compatibilidad con schema actual)
            console.warn("[saveSelectedIdea] Full insert failed, retrying without new columns:", insertError.message);

            const payloadFallback = {
                titulo: title,
                contenido: caption,
                embedding: embedding,
            };

            const { data, error } = await vectorsClient
                .from("ideas_contenido")
                .insert(payloadFallback)
                .select();

            if (error) {
                console.error("[saveSelectedIdea] Supabase INSERT Error (fallback):", JSON.stringify(error, null, 2));
                return { success: false, error: error.message, details: error };
            }

            console.log("[saveSelectedIdea] Supabase INSERT Success (fallback payload). Data returned:", data);
            return { success: true, data };
        }

    } catch (error: any) {
        console.error("[saveSelectedIdea] CRITICAL UNCAUGHT ERROR:", error);
        return { success: false, error: error.message };
    }
}
