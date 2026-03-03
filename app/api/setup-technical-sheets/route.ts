import { NextResponse } from "next/server";
import { vectorsClient } from "@/lib/supabase/vectors-client";

/**
 * POST /api/setup-technical-sheets
 *
 * Verifica que la tabla module_technical_sheets existe en la DB de vectores,
 * que el bucket 'fichas_tecnicas' existe en Supabase Storage,
 * y que la columna pdf_url existe en la tabla.
 *
 * Si algo no existe, devuelve instrucciones para configurarlo manualmente.
 *
 * NOTA: Supabase no permite CREATE TABLE ni CREATE BUCKET via API con anon key,
 * por eso deben crearse manualmente desde el dashboard.
 */
export async function POST() {
    try {
        // ── 1. Verificar que la tabla existe ──────────────────────────────────
        const { count, error } = await vectorsClient
            .from("module_technical_sheets")
            .select("*", { count: "exact", head: true });

        if (error) {
            // Código 42P01 = tabla no existe en PostgreSQL
            const tableNotFound =
                error.code === "42P01" ||
                error.message?.toLowerCase().includes("does not exist") ||
                error.message?.toLowerCase().includes("relation") ||
                (error as { details?: string }).details
                    ?.toLowerCase()
                    .includes("does not exist");

            if (tableNotFound) {
                return NextResponse.json(
                    {
                        ok: false,
                        tableExists: false,
                        bucketExists: false,
                        pdfUrlColumnExists: false,
                        allReady: false,
                        message:
                            "La tabla module_technical_sheets NO existe. " +
                            "Ejecuta el archivo scripts/create-technical-sheets-table.sql " +
                            "en el SQL Editor del dashboard de Supabase vectores.",
                        sqlFile: "scripts/create-technical-sheets-table.sql",
                        instructions:
                            "1. Ejecuta scripts/create-technical-sheets-table.sql en el SQL Editor de Supabase Vectores.\n" +
                            "2. Crea el bucket 'fichas_tecnicas' en Supabase Storage (instancia Vectores) como bucket público.\n" +
                            "3. Agrega la columna pdf_url ejecutando: ALTER TABLE module_technical_sheets ADD COLUMN IF NOT EXISTS pdf_url TEXT;",
                    },
                    { status: 404 }
                );
            }

            // Otro error inesperado
            return NextResponse.json(
                {
                    ok: false,
                    tableExists: false,
                    bucketExists: false,
                    pdfUrlColumnExists: false,
                    allReady: false,
                    message: "Error al verificar la tabla.",
                    error: error.message,
                    code: error.code,
                    instructions: null,
                },
                { status: 500 }
            );
        }

        const tableExists = true;

        // ── 2. Verificar que el bucket 'fichas_tecnicas' existe ───────────────
        const { data: buckets, error: bucketsError } =
            await vectorsClient.storage.listBuckets();
        const bucketExists =
            !bucketsError &&
            (buckets?.some((b) => b.name === "fichas_tecnicas") ?? false);

        // ── 3. Verificar que la columna pdf_url existe ────────────────────────
        const { error: columnError } = await vectorsClient
            .from("module_technical_sheets")
            .select("pdf_url")
            .limit(1);
        const pdfUrlColumnExists = !columnError;

        // ── 4. Construir instrucciones si algo falta ──────────────────────────
        const missingSteps: string[] = [];
        if (!bucketExists) {
            missingSteps.push(
                "Crea el bucket 'fichas_tecnicas' en Supabase Storage (instancia Vectores) como bucket público."
            );
        }
        if (!pdfUrlColumnExists) {
            missingSteps.push(
                "Agrega la columna pdf_url ejecutando en el SQL Editor de Supabase Vectores: " +
                    "ALTER TABLE module_technical_sheets ADD COLUMN IF NOT EXISTS pdf_url TEXT;"
            );
        }

        const allReady = tableExists && bucketExists && pdfUrlColumnExists;
        const instructions =
            missingSteps.length > 0
                ? missingSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")
                : null;

        return NextResponse.json({
            ok: allReady,
            tableExists,
            bucketExists,
            pdfUrlColumnExists,
            allReady,
            rowCount: count ?? 0,
            message: allReady
                ? "La tabla, el bucket y la columna pdf_url están listos."
                : "Algunos recursos no están configurados. Revisa las instrucciones.",
            instructions,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return NextResponse.json(
            {
                ok: false,
                tableExists: false,
                bucketExists: false,
                pdfUrlColumnExists: false,
                allReady: false,
                message,
                error: message,
                instructions: null,
            },
            { status: 500 }
        );
    }
}
