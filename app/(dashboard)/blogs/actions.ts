"use server";

import { runBlogTopicAgent } from "@/lib/agents/blog-topic-agent";
import { runBlogWriterAgent } from "@/lib/agents/blog-writer-agent";
import { createProductionClient } from "@/lib/supabase/production-client";
import { revalidatePath } from "next/cache";
import { blogTypeLabels, blogTypeStructures } from "./blog-types";
import type { BlogType } from "./blog-types";

interface BlogProposal {
    id: string;
    title: string;
    hook: string;
    summary: string;
    keyPoints: string[];
    relevance: string;
    estimatedReadTime: string;
    tags: string[];
    blogType: BlogType;
}

type GenerateResult = {
    success: true;
    proposals: BlogProposal[];
} | {
    success: false;
    error: string;
};

type SaveBlogResult = {
    success: true;
    blogId: string;
} | {
    success: false;
    error: string;
};

export interface GeneratedBlog {
    title: string;
    description: string;
    hook: string;
    content: string;
}

type GenerateBlogResult = {
    success: true;
    blog: GeneratedBlog;
} | {
    success: false;
    error: string;
};

function generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function generateSlug(title: string): string {
    return title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // remover acentos
        .replace(/[^a-z0-9\s-]/g, "") // solo alfanuméricos, espacios y guiones
        .replace(/\s+/g, "-") // espacios a guiones
        .replace(/-+/g, "-") // guiones múltiples a uno
        .replace(/^-|-$/g, "") // remover guiones al inicio/final
        .substring(0, 100) // limitar longitud
        + "-" + Date.now().toString(36); // agregar timestamp para unicidad
}

/**
 * Extrae JSON válido de la respuesta del agente, limpiando bloques de código
 * markdown, texto antes/después del JSON, y otros artefactos comunes.
 */
function extractJSON(raw: string): string {
    let text = raw.trim();

    // 1. Remover bloques ```json ... ``` o ``` ... ```
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
        text = codeBlockMatch[1].trim();
    }

    // 2. Si aún tiene ``` sueltos, removerlos
    text = text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");

    // 3. Extraer desde la primera { hasta la última }
    const firstBrace = text.indexOf("{");
    const lastBrace = text.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        text = text.substring(firstBrace, lastBrace + 1);
    }

    return text;
}

/**
 * Server action: genera propuestas de blog usando el agente de OpenAI.
 */
export async function generateBlogProposals(
    topic: string,
    blogType: BlogType
): Promise<GenerateResult> {
    try {
        // Validación
        if (!topic || !topic.trim()) {
            return { success: false, error: "El tema es requerido" };
        }

        if (!blogTypeLabels[blogType]) {
            return { success: false, error: "Tipo de blog inválido" };
        }

        // Consultar propuestas y blogs existentes para evitar duplicados
        const supabase = createProductionClient();

        // 1. Consultar blogs_topic (propuestas guardadas)
        const { data: existingTopics, error: topicsError } = await supabase
            .from("blogs_topic")
            .select("title")
            .order("created_at", { ascending: false })
            .limit(50);

        if (topicsError) {
            console.warn("Warning: No se pudieron consultar blogs_topic para dedup:", topicsError.message);
        }

        // 2. Consultar community_guides (blogs guardados)
        const { data: existingBlogs, error: blogsError } = await supabase
            .from("community_guides")
            .select("title")
            .order("created_at", { ascending: false })
            .limit(50);

        if (blogsError) {
            console.warn("Warning: No se pudieron consultar community_guides para dedup:", blogsError.message);
        }

        // 3. Combinar títulos únicos de ambas fuentes
        const allTitles = new Set<string>();
        if (existingTopics) {
            existingTopics.forEach(t => allTitles.add(t.title));
        }
        if (existingBlogs) {
            existingBlogs.forEach(b => allTitles.add(b.title));
        }

        let existingContext = "";
        if (allTitles.size > 0) {
            const topicList = Array.from(allTitles).map(t => `- "${t}"`).join("\n");
            existingContext = `\n\nIMPORTANTE: Los siguientes blogs ya existen o están en proceso. NO propongas temas iguales o muy similares a estos:\n${topicList}\n`;
        }

        // Construir prompt con tema y tipo de blog
        const prompt = `Genera propuestas de artículos de blog sobre el tema: "${topic.trim()}".

Tipo de blog: ${blogTypeLabels[blogType].label}
Objetivo del tipo: ${blogTypeStructures[blogType].objective}
Estructura de secciones esperada: ${blogTypeStructures[blogType].sections.join(" → ")}
${existingContext}
Genera entre 3 y 5 propuestas. Recuerda: SOLO JSON válido, sin texto adicional, sin bloques de código markdown.`;

        // Ejecutar agente
        const agentResult = await runBlogTopicAgent(prompt);

        // Limpiar y extraer JSON de la respuesta del agente
        const jsonText = extractJSON(agentResult.output_text);

        let parsed: { proposals: Array<{
            title?: string;
            hook?: string;
            summary?: string;
            keyPoints?: string[];
            relevance?: string;
            tags?: string[];
            estimatedReadTime?: string;
        }> };

        try {
            parsed = JSON.parse(jsonText);
        } catch (parseError) {
            console.error("Error parsing agent JSON output:", agentResult.output_text);
            console.error("Extracted text attempted:", jsonText);
            console.error("Parse error:", parseError);
            return { success: false, error: "El agente devolvió un formato inválido. Intenta de nuevo." };
        }

        if (!parsed.proposals || !Array.isArray(parsed.proposals) || parsed.proposals.length === 0) {
            return { success: false, error: "El agente no devolvió propuestas válidas. Intenta de nuevo." };
        }

        // Normalizar al tipo BlogProposal del frontend
        const proposals: BlogProposal[] = parsed.proposals.map((p) => ({
            id: generateId(),
            title: p.title || "Sin título",
            hook: p.hook || "",
            summary: p.summary || "Sin descripción",
            keyPoints: Array.isArray(p.keyPoints) ? p.keyPoints : [],
            relevance: p.relevance || "",
            estimatedReadTime: p.estimatedReadTime || "8 min",
            tags: Array.isArray(p.tags) ? p.tags : [],
            blogType,
        }));

        return { success: true, proposals };
    } catch (error) {
        console.error("Error in generateBlogProposals:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al generar propuestas";
        return { success: false, error: message };
    }
}

/**
 * Server action: genera un blog completo a partir de una propuesta seleccionada.
 */
export async function generateBlogFromProposal(
    proposal: {
        title: string;
        hook: string;
        summary: string;
        keyPoints: string[];
        relevance: string;
        tags: string[];
        blogType: BlogType;
    }
): Promise<GenerateBlogResult> {
    try {
        if (!proposal.title) {
            return { success: false, error: "La propuesta no tiene título" };
        }

        const structure = blogTypeStructures[proposal.blogType];
        const typeLabel = blogTypeLabels[proposal.blogType];

        const prompt = `Redacta un artículo de blog completo basándote en la siguiente propuesta:

${JSON.stringify(proposal, null, 2)}

TIPO DE BLOG: ${typeLabel.label}
OBJETIVO: ${structure.objective}

ESTRUCTURA OBLIGATORIA DE SECCIONES (cada una debe ser un ## heading):
${structure.sections.map((s, i) => `${i + 1}. ${s}`).join("\n")}

INSTRUCCIONES:
- Usa file_search para buscar información relevante en los documentos y sustentar el contenido.
- Sigue EXACTAMENTE la estructura de secciones indicada arriba. Cada sección debe ser un ## heading.
- NO mezcles secciones de otros tipos de blog. Sigue SOLO la estructura de "${typeLabel.label}".
- Desarrolla cada sección con contenido sustancial (mínimo 2-3 párrafos por sección).
- Recuerda: SOLO JSON válido con los campos title, description, hook y content. Sin bloques de código markdown.`;

        const agentResult = await runBlogWriterAgent(prompt);

        const jsonText = extractJSON(agentResult.output_text);

        let parsed: {
            title?: string;
            description?: string;
            hook?: string;
            content?: string;
        };

        try {
            parsed = JSON.parse(jsonText);
        } catch (parseError) {
            console.error("Error parsing blog writer JSON output:", agentResult.output_text);
            console.error("Extracted text attempted:", jsonText);
            console.error("Parse error:", parseError);
            return { success: false, error: "El agente devolvió un formato inválido. Intenta de nuevo." };
        }

        if (!parsed.content) {
            return { success: false, error: "El agente no generó contenido para el blog. Intenta de nuevo." };
        }

        const blog: GeneratedBlog = {
            title: parsed.title || proposal.title,
            description: parsed.description || proposal.summary,
            hook: parsed.hook || proposal.hook,
            content: parsed.content,
        };

        return { success: true, blog };
    } catch (error) {
        console.error("Error in generateBlogFromProposal:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al generar el blog";
        return { success: false, error: message };
    }
}

/**
 * Server action: guarda el blog en community_guides y la propuesta en blogs_topic.
 */
export async function saveBlogAndTopic(
    blog: {
        title: string;
        description: string;
        hook: string;
        content: string;
        blogType: BlogType;
    },
    proposal: {
        title: string;
        hook: string;
        summary: string;
        tags: string[];
    },
    topic: string
): Promise<SaveBlogResult> {
    try {
        const supabase = createProductionClient();

        // 1. Insertar propuesta en blogs_topic
        const { error: topicError } = await supabase
            .from("blogs_topic")
            .insert([{
                title: proposal.title,
                description: proposal.summary,
                hook: proposal.hook,
                keywords: proposal.tags.join(", "),
            }]);

        if (topicError) {
            console.error("Error inserting blogs_topic:", topicError);
            throw new Error(`Error al guardar la propuesta: ${topicError.message}`);
        }

        // 2. Insertar blog en community_guides
        // FK Protocol: community_id y author_id fijos para producción
        const COMMUNITY_ID = "b58c1f01-e863-4b6a-aad9-ef53873bd428";
        const AUTHOR_ID = "5fe93bae-055a-4b24-9e66-c849b8b913e9";

        const slug = generateSlug(blog.title);

        const { data: blogData, error: blogError } = await supabase
            .from("community_guides")
            .insert([{
                community_id: COMMUNITY_ID,
                author_id: AUTHOR_ID,
                title: blog.title,
                description: blog.description,
                hook: blog.hook,
                content: blog.content,
                slug: slug,
                topic: topic,
                status: "draft",
                blog_type: blog.blogType,
            }])
            .select("id")
            .single();

        if (blogError) {
            console.error("Error inserting community_guides:", blogError);
            throw new Error(`Error al guardar el blog: ${blogError.message}`);
        }

        return { success: true, blogId: blogData.id };
    } catch (error) {
        console.error("Error in saveBlogAndTopic:", error);
        const message = error instanceof Error ? error.message : "Error desconocido al guardar";
        return { success: false, error: message };
    }
}

export interface BlogSummary {
    id: string;
    title: string;
    description: string;
    hook: string;
    status: string;
    topic: string;
    slug: string;
    created_at: string;
    blog_type: string | null;
}

export interface BlogFull {
    id: string;
    title: string;
    description: string;
    hook: string;
    content: string;
    status: string;
    topic: string;
    slug: string;
    created_at: string;
    community_id: string;
    author_id: string;
    blog_type: string | null;
}

export interface BlogTopicData {
    id: string;
    title: string;
    description: string;
    hook: string;
    keywords: string;
    created_at: string;
}

export async function fetchBlogs(): Promise<{ success: true; blogs: BlogSummary[] } | { success: false; error: string }> {
    try {
        const supabase = createProductionClient();
        const { data, error } = await supabase
            .from("community_guides")
            .select("id, title, description, hook, status, topic, slug, created_at, blog_type")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Error fetching blogs:", error);
            return { success: false, error: error.message };
        }

        return { success: true, blogs: data || [] };
    } catch (error) {
        console.error("Error in fetchBlogs:", error);
        const message = error instanceof Error ? error.message : "Error desconocido";
        return { success: false, error: message };
    }
}

export async function updateBlogStatus(
    blogId: string,
    status: "draft" | "published" | "archived"
): Promise<{ success: true } | { success: false; error: string }> {
    try {
        const supabase = createProductionClient();
        const { error } = await supabase
            .from("community_guides")
            .update({ status })
            .eq("id", blogId);

        if (error) {
            console.error("Error updating blog status:", error);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error("Error in updateBlogStatus:", error);
        const message = error instanceof Error ? error.message : "Error desconocido";
        return { success: false, error: message };
    }
}

export async function fetchBlogById(
    blogId: string
): Promise<{ success: true; blog: BlogFull } | { success: false; error: string }> {
    try {
        const supabase = createProductionClient();
        const { data, error } = await supabase
            .from("community_guides")
            .select("id, title, description, hook, content, status, topic, slug, created_at, community_id, author_id, blog_type")
            .eq("id", blogId)
            .single();

        if (error) {
            console.error("Error fetching blog:", error);
            return { success: false, error: error.message };
        }

        return { success: true, blog: data };
    } catch (error) {
        console.error("Error in fetchBlogById:", error);
        const message = error instanceof Error ? error.message : "Error desconocido";
        return { success: false, error: message };
    }
}

export async function updateBlogContent(
    blogId: string,
    blog: { title: string; description: string; hook: string; content: string },
    originalTitle?: string
): Promise<{ success: true } | { success: false; error: string }> {
    try {
        const supabase = createProductionClient();
        const slug = generateSlug(blog.title);
        const { error } = await supabase
            .from("community_guides")
            .update({
                title: blog.title,
                description: blog.description,
                hook: blog.hook,
                content: blog.content,
                slug: slug,
            })
            .eq("id", blogId);

        if (error) {
            console.error("Error updating blog content:", error);
            return { success: false, error: error.message };
        }

        // Sync title in blogs_topic if title changed
        if (originalTitle && originalTitle !== blog.title) {
            const { error: topicError } = await supabase
                .from("blogs_topic")
                .update({ title: blog.title })
                .eq("title", originalTitle);

            if (topicError) {
                console.warn("Warning: could not sync blogs_topic title:", topicError.message);
                // Non-blocking — the blog update already succeeded
            }
        }

        return { success: true };
    } catch (error) {
        console.error("Error in updateBlogContent:", error);
        const message = error instanceof Error ? error.message : "Error desconocido";
        return { success: false, error: message };
    }
}

export async function fetchBlogTopic(
    blogTitle: string
): Promise<{ success: true; topic: BlogTopicData } | { success: false; error: string }> {
    try {
        const supabase = createProductionClient();
        const { data, error } = await supabase
            .from("blogs_topic")
            .select("id, title, description, hook, keywords, created_at")
            .eq("title", blogTitle)
            .order("created_at", { ascending: false })
            .limit(1)
            .single();

        if (error) {
            console.error("Error fetching blog topic:", error);
            return { success: false, error: error.message };
        }

        return { success: true, topic: data };
    } catch (error) {
        console.error("Error in fetchBlogTopic:", error);
        const message = error instanceof Error ? error.message : "Error desconocido";
        return { success: false, error: message };
    }
}

export async function deleteBlog(
    blogId: string,
    blogTitle: string
): Promise<{ success: true } | { success: false; error: string }> {
    try {
        const supabase = createProductionClient();

        // 1. Delete associated topic from blogs_topic (by title match)
        // This is best-effort — if no topic exists, we still proceed
        const { error: topicError } = await supabase
            .from("blogs_topic")
            .delete()
            .eq("title", blogTitle);

        if (topicError) {
            console.warn("Warning: could not delete blog topic:", topicError.message);
            // Don't fail the whole operation — the topic might not exist
        }

        // 2. Delete the blog from community_guides
        const { error } = await supabase
            .from("community_guides")
            .delete()
            .eq("id", blogId);

        if (error) {
            return { success: false, error: error.message };
        }

        revalidatePath("/blogs");
        return { success: true };
    } catch (error) {
        console.error("Error in deleteBlog:", error);
        const message = error instanceof Error ? error.message : "Error desconocido";
        return { success: false, error: message };
    }
}
