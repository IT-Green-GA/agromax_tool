"use server";

import { vectorsClient } from "@/lib/supabase/vectors-client";
import OpenAI from "openai";

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY_AGENT || process.env.OPENAI_API_KEY,
});

export async function getSimilarIdeas(topic: string, limit: number = 5): Promise<string[]> {
    try {
        if (!topic.trim()) return [];

        console.log(`[getSimilarIdeas] Searching for similar topics to: ${topic}`);

        // 1. Generar embedding del topic
        const embeddingResponse = await openai.embeddings.create({
            model: "text-embedding-3-small",
            input: topic,
            encoding_format: "float",
        });

        const embedding = embeddingResponse.data[0].embedding;

        // 2. Buscar similitudes usando RPC
        // Asumimos que existe una función 'match_ideas' en la BD de vectores
        const { data: documents, error } = await vectorsClient.rpc("match_ideas", {
            query_embedding: embedding,
            match_threshold: 0.6, // Umbral de similitud (ajustable)
            match_count: limit,
        });

        if (error) {
            console.error("[getSimilarIdeas] Supabase RPC Error:", error);
            // Si falla (ej. no existe la función), devolvemos array vacío para no romper el flujo
            return [];
        }

        if (!documents || documents.length === 0) {
            return [];
        }

        // Extraer solo los títulos
        const titles = documents.map((doc: any) => doc.titulo);
        console.log(`[getSimilarIdeas] Found ${titles.length} similar ideas:`, titles);

        return titles;

    } catch (error: any) {
        console.error("[getSimilarIdeas] Error:", error);
        return [];
    }
}
