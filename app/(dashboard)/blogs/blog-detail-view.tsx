"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
    ArrowLeft,
    Save,
    Eye,
    Edit3,
    Loader2,
    Download,
    Database,
    Send,
    Archive,
    FileEdit,
    Trash2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
// @ts-ignore
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
    fetchBlogById,
    updateBlogStatus,
    updateBlogContent,
    fetchBlogTopic,
    deleteBlog,
} from "./actions";
import type { BlogFull, BlogTopicData } from "./actions";

interface BlogDetailViewProps {
    blogId: string;
    onBack: () => void;
}

const statusMap: Record<string, { label: string; variant: "draft" | "published" | "archived" }> = {
    draft: { label: "Borrador", variant: "draft" },
    published: { label: "Publicado", variant: "published" },
    archived: { label: "Archivado", variant: "archived" },
};

const statusIcons: Record<string, React.ReactNode> = {
    draft: <FileEdit className="h-4 w-4" />,
    published: <Send className="h-4 w-4" />,
    archived: <Archive className="h-4 w-4" />,
};

type BlogStatus = "draft" | "published" | "archived";

// Transiciones de estado permitidas
const statusTransitions: Record<BlogStatus, { next: BlogStatus; label: string }[]> = {
    draft: [
        { next: "published", label: "Publicar" },
        { next: "archived", label: "Archivar" },
    ],
    published: [
        { next: "draft", label: "Volver a borrador" },
        { next: "archived", label: "Archivar" },
    ],
    archived: [
        { next: "draft", label: "Volver a borrador" },
    ],
};

export function BlogDetailView({ blogId, onBack }: BlogDetailViewProps) {
    const [blog, setBlog] = useState<BlogFull | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Editable fields (only used when status === "draft")
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [hook, setHook] = useState("");
    const [content, setContent] = useState("");

    const [isPreview, setIsPreview] = useState(true); // Default to preview mode
    const [isSaving, setIsSaving] = useState(false);
    const [isChangingStatus, setIsChangingStatus] = useState(false);
    const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

    // Blog topic modal
    const [showTopicModal, setShowTopicModal] = useState(false);
    const [topicData, setTopicData] = useState<BlogTopicData | null>(null);
    const [isLoadingTopic, setIsLoadingTopic] = useState(false);

    // Delete modal
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const isDraft = blog?.status === "draft";
    const isEditing = isDraft && !isPreview;

    // Load blog data
    const loadBlog = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const result = await fetchBlogById(blogId);
            if (!result.success) {
                setError(result.error);
                return;
            }
            setBlog(result.blog);
            setTitle(result.blog.title);
            setDescription(result.blog.description);
            setHook(result.blog.hook);
            setContent(result.blog.content);
            // If not draft, always show preview
            if (result.blog.status !== "draft") {
                setIsPreview(true);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error al cargar el blog");
        } finally {
            setIsLoading(false);
        }
    }, [blogId]);

    useEffect(() => {
        loadBlog();
    }, [loadBlog]);

    // Save content changes (only for drafts)
    const handleSaveContent = async () => {
        if (!blog || !isDraft) return;
        if (!title.trim() || !content.trim()) {
            toast.error("Campos requeridos", {
                description: "El título y el contenido son obligatorios.",
            });
            return;
        }

        setIsSaving(true);
        try {
            const result = await updateBlogContent(blog.id, {
                title: title.trim(),
                description: description.trim(),
                hook: hook.trim(),
                content: content,
            }, blog.title);

            if (!result.success) {
                toast.error("Error al guardar", { description: result.error });
                return;
            }

            // Update local state
            setBlog({
                ...blog,
                title: title.trim(),
                description: description.trim(),
                hook: hook.trim(),
                content: content,
            });

            toast.success("Cambios guardados", {
                description: "El blog se actualizó correctamente.",
            });
        } catch (err) {
            toast.error("Error al guardar", {
                description: err instanceof Error ? err.message : "Error desconocido",
            });
        } finally {
            setIsSaving(false);
        }
    };

    // Change blog status
    const handleChangeStatus = async (newStatus: BlogStatus) => {
        if (!blog) return;

        setIsChangingStatus(true);
        try {
            const result = await updateBlogStatus(blog.id, newStatus);

            if (!result.success) {
                toast.error("Error al cambiar estado", { description: result.error });
                return;
            }

            setBlog({ ...blog, status: newStatus });

            // If moving away from draft, switch to preview
            if (newStatus !== "draft") {
                setIsPreview(true);
            }

            const statusLabel = statusMap[newStatus]?.label || newStatus;
            toast.success("Estado actualizado", {
                description: `El blog ahora está como "${statusLabel}".`,
            });
        } catch (err) {
            toast.error("Error al cambiar estado", {
                description: err instanceof Error ? err.message : "Error desconocido",
            });
        } finally {
            setIsChangingStatus(false);
        }
    };

    // Fetch blog topic data
    const handleShowTopic = async () => {
        if (!blog) return;

        setShowTopicModal(true);
        setIsLoadingTopic(true);
        setTopicData(null);

        try {
            const result = await fetchBlogTopic(blog.title);
            if (result.success) {
                setTopicData(result.topic);
            } else {
                toast.error("No se encontró la propuesta", {
                    description: result.error,
                });
            }
        } catch (err) {
            toast.error("Error al cargar propuesta", {
                description: err instanceof Error ? err.message : "Error desconocido",
            });
        } finally {
            setIsLoadingTopic(false);
        }
    };

    // Delete blog permanently
    const handleDeleteBlog = async () => {
        if (!blog) return;
        setIsDeleting(true);
        try {
            const result = await deleteBlog(blog.id, blog.title);
            if (!result.success) {
                toast.error("Error al eliminar", { description: result.error });
                return;
            }
            toast.success("Blog eliminado", {
                description: "El blog fue eliminado permanentemente.",
            });
            onBack(); // Return to library
        } catch (err) {
            toast.error("Error al eliminar", {
                description: err instanceof Error ? err.message : "Error desconocido",
            });
        } finally {
            setIsDeleting(false);
            setShowDeleteModal(false);
        }
    };

    // Download PDF
    const handleDownloadPdf = async () => {
        if (!blog) return;

        setIsDownloadingPdf(true);
        try {
            const { jsPDF } = await import("jspdf");

            const pdfTitle = isDraft ? title : blog.title;
            const pdfHook = isDraft ? hook : blog.hook;
            const pdfDescription = isDraft ? description : blog.description;
            const pdfContent = isDraft ? content : blog.content;

            const pdf = new jsPDF("p", "mm", "a4");
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const marginLeft = 15;
            const marginRight = 15;
            const marginTop = 68;
            const marginBottom = 30;
            const contentWidth = pageWidth - marginLeft - marginRight;

            // Load letterhead image as base64
            const letterheadResponse = await fetch("/sheet/hoja_membretada.png");
            const letterheadBlob = await letterheadResponse.blob();
            const letterheadBase64 = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result as string);
                reader.readAsDataURL(letterheadBlob);
            });

            const addLetterhead = () => {
                pdf.addImage(letterheadBase64, "PNG", 0, 0, pageWidth, pageHeight);
            };

            // Place letterhead on first page
            addLetterhead();

            let y = marginTop;

            let currentPage = 1;

            const addNewPageIfNeeded = (neededHeight: number) => {
                if (y + neededHeight > pageHeight - marginBottom) {
                    pdf.addPage();
                    addLetterhead();
                    currentPage++;
                    y = marginTop;
                }
            };

            // Helper to clean inline markdown
            const cleanInline = (text: string) =>
                text
                    .replace(/\*\*(.+?)\*\*/g, "$1")
                    .replace(/\*(.+?)\*/g, "$1")
                    .replace(/__(.+?)__/g, "$1")
                    .replace(/_(.+?)_/g, "$1")
                    .replace(/\[\d+\]/g, "")           // Remove [1], [2], etc.
                    .replace(/\(Fuente:[^)]*\)/gi, "") // Remove (Fuente: ...)
                    .replace(/\(Según[^)]*\)/gi, "");  // Remove (Según ...)

            // Preprocess and normalize markdown before line-by-line parsing
            const normalizeMarkdown = (raw: string): string => {
                // 1. Normalize line endings
                let text = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

                // 2. Fix collapsed lines: if fewer than 3 newlines and longer than 500 chars,
                //    insert \n\n before block-level markdown patterns
                const newlineCount = (text.match(/\n/g) || []).length;
                if (newlineCount < 3 && text.length > 500) {
                    text = text
                        .replace(/(#{1,3} )/g, "\n\n$1")
                        .replace(/([-*] )/g, "\n\n$1")
                        .replace(/(\d+\. )/g, "\n\n$1");
                    // For table rows, only insert \n\n before lines that START with |
                    // (not mid-row pipes). Process line-by-line.
                    const collapsedLines = text.split("\n");
                    const fixedLines: string[] = [];
                    for (let ci = 0; ci < collapsedLines.length; ci++) {
                        const cl = collapsedLines[ci].trimStart();
                        if (cl.startsWith("| ") && ci > 0 && fixedLines.length > 0 && fixedLines[fixedLines.length - 1].trim() !== "") {
                            fixedLines.push("");
                            fixedLines.push(collapsedLines[ci]);
                        } else {
                            fixedLines.push(collapsedLines[ci]);
                        }
                    }
                    text = fixedLines.join("\n");
                }

                // 3. Fix double pipes: || → | |
                text = text.replace(/\|\|/g, "| |");

                // 4. Fix missing table separator row
                const tableFixLines = text.split("\n");
                const resultLines: string[] = [];
                let idx = 0;
                while (idx < tableFixLines.length) {
                    const line = tableFixLines[idx];
                    if (line.trimEnd().startsWith("|")) {
                        // Collect the full table block
                        const tableBlock: string[] = [];
                        while (idx < tableFixLines.length && tableFixLines[idx].trimEnd().startsWith("|")) {
                            tableBlock.push(tableFixLines[idx]);
                            idx++;
                        }
                        // Check if there is a separator row
                        const hasSeparator = tableBlock.some(tl => {
                            const cells = tl.split("|").filter((_, ci, arr) => ci > 0 && ci < arr.length - 1).map(c => c.trim());
                            return cells.length > 0 && cells.every(c => /^:?-{3,}:?$/.test(c));
                        });
                        if (!hasSeparator && tableBlock.length >= 1) {
                            // Count columns from first row
                            const firstRowCells = tableBlock[0].split("|").filter((_, ci, arr) => ci > 0 && ci < arr.length - 1);
                            const numCols = firstRowCells.length || 1;
                            const sepRow = "| " + Array(numCols).fill("---").join(" | ") + " |";
                            // Insert separator after first row
                            tableBlock.splice(1, 0, sepRow);
                        }
                        for (const tl of tableBlock) {
                            resultLines.push(tl);
                        }
                    } else {
                        resultLines.push(line);
                        idx++;
                    }
                }
                text = resultLines.join("\n");

                // 5. Ensure blank lines around block elements
                const spacingLines = text.split("\n");
                const spacedLines: string[] = [];
                for (let si = 0; si < spacingLines.length; si++) {
                    const cur = spacingLines[si];
                    const prev = si > 0 ? spacingLines[si - 1] : "";
                    const next = si < spacingLines.length - 1 ? spacingLines[si + 1] : "";

                    // Insert blank line before headings if previous line is not blank
                    if (/^#{1,3} /.test(cur) && prev.trim() !== "") {
                        spacedLines.push("");
                    }
                    // Insert blank line before table row if previous line is not a table row and not blank
                    if (cur.startsWith("| ") && !prev.startsWith("|") && prev.trim() !== "") {
                        spacedLines.push("");
                    }
                    // Insert blank line before list items if previous line is not also a list item and not blank
                    if (/^([-*] |\d+\. )/.test(cur) && !/^([-*] |\d+\. )/.test(prev) && prev.trim() !== "") {
                        spacedLines.push("");
                    }

                    spacedLines.push(cur);

                    // Insert blank line after table block (last consecutive | line) if next line is not blank
                    if (cur.startsWith("|") && !next.startsWith("|") && next.trim() !== "") {
                        spacedLines.push("");
                    }
                }
                text = spacedLines.join("\n");

                // 6. Collapse excessive blank lines (3+ → 2)
                text = text.replace(/\n{3,}/g, "\n\n");

                // 7. Anchor complex elements: ensure at least one line of normal text
                //    before the first list/table/formula after a heading or at document start
                const anchorLines = text.split("\n");
                const anchoredLines: string[] = [];
                let needsAnchor = true; // true at document start

                for (let ai = 0; ai < anchorLines.length; ai++) {
                    const cur = anchorLines[ai];
                    const trimmed = cur.trim();

                    // After a heading or at document start, we need anchor text
                    if (/^#{1,3} /.test(trimmed)) {
                        anchoredLines.push(cur);
                        needsAnchor = true;
                        continue;
                    }

                    // Blank lines dont count as anchor
                    if (trimmed === "") {
                        anchoredLines.push(cur);
                        continue;
                    }

                    // If we need an anchor and this is a complex element, skip
                    // (the content itself is fine, we just need to ensure there is
                    //  normal text before it — but we cant INSERT text, so we just
                    //  ensure the spacing is correct by adding an extra blank line)
                    // Actually: we ensure the RENDERING handles this — see below
                    anchoredLines.push(cur);

                    // Any non-blank, non-heading line counts as anchor text
                    if (!(/^[-*] /.test(trimmed) || /^\d+\. /.test(trimmed) || trimmed.startsWith("|"))) {
                        needsAnchor = false;
                    }
                }
                text = anchoredLines.join("\n");

                // 8. Ensure section closures: paragraphs end with punctuation + double newline
                const closureLines = text.split("\n");
                const closedLines: string[] = [];

                for (let ci = 0; ci < closureLines.length; ci++) {
                    const cur = closureLines[ci];
                    const trimmed = cur.trim();
                    const next = ci < closureLines.length - 1 ? closureLines[ci + 1] : "";
                    const nextTrimmed = next.trim();

                    closedLines.push(cur);

                    // If current line is a non-empty paragraph (not heading, not list, not table, not blank)
                    // and the next line is a heading or table start (block-level transition),
                    // ensure there is a blank line between them
                    if (
                        trimmed !== "" &&
                        !trimmed.startsWith("#") &&
                        !trimmed.startsWith("|") &&
                        !/^[-*] /.test(trimmed) &&
                        !/^\d+\. /.test(trimmed) &&
                        nextTrimmed !== "" &&
                        (nextTrimmed.startsWith("#") || nextTrimmed.startsWith("|"))
                    ) {
                        // Add blank line if not already present
                        if (nextTrimmed !== "") {
                            closedLines.push("");
                        }
                    }

                    // If current line is the last item in a list block (next line is not a list item
                    // and not blank), ensure blank line after
                    if (
                        (/^[-*] /.test(trimmed) || /^\d+\. /.test(trimmed)) &&
                        nextTrimmed !== "" &&
                        !/^[-*] /.test(nextTrimmed) &&
                        !/^\d+\. /.test(nextTrimmed)
                    ) {
                        closedLines.push("");
                    }
                }
                text = closedLines.join("\n");

                // Re-collapse excessive blank lines after closure insertion
                text = text.replace(/\n{3,}/g, "\n\n");

                return text;
            };

            // Sanitize content before PDF rendering: remove repeated titles, AgroMax branding, page markers
            const sanitizeContentForPdf = (content: string, title: string): string => {
                const normalizedTitle = title.toLowerCase().trim();

                // Helper: strip markdown bold/italic markers and heading prefix from a line
                const stripMarkdown = (line: string): string =>
                    line
                        .replace(/^#+\s*/, "")
                        .replace(/\*{1,2}([^*]+)\*{1,2}/g, "$1")
                        .replace(/_{1,2}([^_]+)_{1,2}/g, "$1")
                        .trim();

                // Helper: fuzzy match — >80% character overlap after lowercasing
                const fuzzyMatch = (a: string, b: string): boolean => {
                    const na = a.toLowerCase().trim();
                    const nb = b.toLowerCase().trim();
                    if (na === nb) return true;
                    const longer = na.length > nb.length ? na : nb;
                    const shorter = na.length > nb.length ? nb : na;
                    if (longer.length === 0) return true;
                    let matches = 0;
                    for (const ch of shorter) {
                        if (longer.includes(ch)) matches++;
                    }
                    return matches / longer.length > 0.8;
                };

                const lines = content.split("\n");
                const result: string[] = [];
                let firstNonEmptyNonMetaSeen = false;

                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i];
                    const trimmed = line.trim();

                    // 4. Strip page simulation markers
                    if (
                        /Página\s+\d+/i.test(trimmed) ||
                        /^Continúa\.{3}$/i.test(trimmed) ||
                        /^Continua\.{3}$/i.test(trimmed) ||
                        /^Generado por AgroMax/i.test(trimmed)
                    ) {
                        continue;
                    }

                    // 2. Strip lines that are ONLY "AgroMax" (or variations) — spurious title lines
                    if (/^(AgroMax|Agromax|AGROMAX)$/.test(trimmed)) {
                        continue;
                    }

                    // 2. Strip attribution lines containing AgroMax (but NOT the disclaimer line)
                    const isDisclaimer = /Academia AgroMax/i.test(trimmed);
                    if (!isDisclaimer && /AgroMax\s+(Tool|Equipo|Team)/i.test(trimmed)) {
                        continue;
                    }

                    // 1. Strip lines that match the blog title (with or without heading prefix)
                    const stripped = stripMarkdown(trimmed);
                    if (stripped.toLowerCase() === normalizedTitle) {
                        continue;
                    }

                    // 3. Strip repeated section name at document start (first non-empty, non-metadata line)
                    const isMetadata = /^[-*]\s+\*\*[^*]+\*\*/.test(trimmed);
                    if (!firstNonEmptyNonMetaSeen && trimmed !== "" && !isMetadata) {
                        firstNonEmptyNonMetaSeen = true;
                        if (trimmed.startsWith("# ") && fuzzyMatch(stripped, normalizedTitle)) {
                            continue;
                        }
                    }

                    result.push(line);
                }

                return result.join("\n");
            };

            // Table rendering helper
            const renderTable = (tableLines: string[]) => {
                // 1. Parse rows and alignments (keep existing parsing logic)
                const rows: string[][] = [];
                let alignments: ("left" | "center" | "right")[] = [];

                for (const tl of tableLines) {
                    const cells = tl.split("|").filter((_, i, arr) => i > 0 && i < arr.length - 1).map(c => c.trim());
                    // Check if this is the separator row
                    if (cells.every(c => /^:?-{3,}:?$/.test(c))) {
                        alignments = cells.map(c => {
                            if (c.startsWith(":") && c.endsWith(":")) return "center";
                            if (c.endsWith(":")) return "right";
                            return "left";
                        });
                        continue;
                    }
                    rows.push(cells.map(c => cleanInline(c)));
                }

                if (rows.length === 0) return;

                const numCols = rows[0].length;
                const lineHeight = 4; // mm per line
                const verticalPadding = 3; // mm top+bottom padding per cell
                const minColWidth = 18; // mm minimum column width

                // 2. Calculate content-aware column widths
                pdf.setFont("helvetica", "bold");
                pdf.setFontSize(9);
                const colWidths: number[] = [];
                for (let c = 0; c < numCols; c++) {
                    let maxWidth = 0;
                    for (let r = 0; r < rows.length; r++) {
                        const cellText = rows[r][c] || "";
                        const textWidth = pdf.getTextWidth(cellText);
                        if (textWidth > maxWidth) maxWidth = textWidth;
                    }
                    // Add 6mm padding (3mm each side)
                    colWidths.push(Math.max(minColWidth, maxWidth + 6));
                }

                // 3. Scale columns proportionally if total exceeds contentWidth
                const totalWidth = colWidths.reduce((sum, w) => sum + w, 0);
                if (totalWidth > contentWidth) {
                    const scale = contentWidth / totalWidth;
                    for (let c = 0; c < numCols; c++) {
                        colWidths[c] = Math.max(minColWidth, colWidths[c] * scale);
                    }
                    // Re-normalize after enforcing minimums
                    const newTotal = colWidths.reduce((sum, w) => sum + w, 0);
                    if (newTotal > contentWidth) {
                        const rescale = contentWidth / newTotal;
                        for (let c = 0; c < numCols; c++) {
                            colWidths[c] = colWidths[c] * rescale;
                        }
                    }
                }

                // Helper: draw a single table row (header or data)
                const drawTableRow = (row: string[], rowIndex: number, isHeader: boolean) => {
                    // Calculate dynamic row height based on wrapped lines
                    pdf.setFont("helvetica", isHeader ? "bold" : "normal");
                    pdf.setFontSize(9);
                    let maxLines = 1;
                    const wrappedCells: string[][] = [];
                    for (let c = 0; c < numCols; c++) {
                        const cellText = row[c] || "";
                        const wrapped = pdf.splitTextToSize(cellText, colWidths[c] - 4) as string[];
                        wrappedCells.push(wrapped);
                        if (wrapped.length > maxLines) maxLines = wrapped.length;
                    }
                    const rowHeight = maxLines * lineHeight + verticalPadding;

                    // Draw background
                    if (isHeader) {
                        pdf.setFillColor(240, 240, 240);
                        pdf.rect(marginLeft, y, contentWidth, rowHeight, "F");
                        pdf.setDrawColor(180, 180, 180);
                        pdf.rect(marginLeft, y, contentWidth, rowHeight, "S");
                        pdf.setTextColor(30, 30, 30);
                    } else {
                        if (rowIndex % 2 === 0) {
                            pdf.setFillColor(248, 248, 248);
                            pdf.rect(marginLeft, y, contentWidth, rowHeight, "F");
                        }
                        pdf.setDrawColor(200, 200, 200);
                        pdf.rect(marginLeft, y, contentWidth, rowHeight, "S");
                        pdf.setTextColor(50, 50, 50);
                    }

                    // Draw cell text and column separators
                    let cellX = marginLeft;
                    for (let c = 0; c < numCols; c++) {
                        const colWidth = colWidths[c];
                        const align = alignments[c] || "left";
                        let textX = cellX + 2;
                        if (align === "center") textX = cellX + colWidth / 2;
                        else if (align === "right") textX = cellX + colWidth - 2;

                        // Render each wrapped line
                        const wrapped = wrappedCells[c];
                        for (let li = 0; li < wrapped.length; li++) {
                            pdf.text(wrapped[li], textX, y + verticalPadding + li * lineHeight, { align });
                        }

                        // Column separator (vertical line between columns)
                        if (c > 0) {
                            pdf.line(cellX, y, cellX, y + rowHeight);
                        }
                        cellX += colWidth;
                    }

                    y += rowHeight;
                    return rowHeight;
                };

                // 5. Render header row (with page break check)
                const headerRow = rows[0];
                // Pre-calculate header row height for page break check
                pdf.setFont("helvetica", "bold");
                pdf.setFontSize(9);
                let headerMaxLines = 1;
                for (let c = 0; c < numCols; c++) {
                    const wrapped = pdf.splitTextToSize(headerRow[c] || "", colWidths[c] - 4) as string[];
                    if (wrapped.length > headerMaxLines) headerMaxLines = wrapped.length;
                }
                const headerRowHeight = headerMaxLines * lineHeight + verticalPadding;
                addNewPageIfNeeded(headerRowHeight + 2);
                drawTableRow(headerRow, 0, true);

                // 6. Render data rows (with page break check + header repeat)
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(9);
                for (let r = 1; r < rows.length; r++) {
                    const row = rows[r];
                    // Pre-calculate row height for page break check
                    let rowMaxLines = 1;
                    for (let c = 0; c < numCols; c++) {
                        const wrapped = pdf.splitTextToSize(row[c] || "", colWidths[c] - 4) as string[];
                        if (wrapped.length > rowMaxLines) rowMaxLines = wrapped.length;
                    }
                    const rowHeight = rowMaxLines * lineHeight + verticalPadding;

                    const prevY = y;
                    addNewPageIfNeeded(rowHeight + 2);
                    // If a page break occurred, re-draw the header row on the new page
                    if (y !== prevY) {
                        drawTableRow(headerRow, 0, true);
                    }
                    drawTableRow(row, r, false);
                }

                // 7. Post-table gap
                y += 4;
            };

            // Title
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(22);
            pdf.setTextColor(30, 30, 30);
            const titleLines = pdf.splitTextToSize(pdfTitle, contentWidth) as string[];
            addNewPageIfNeeded(titleLines.length * 10 + 4);
            pdf.text(titleLines, marginLeft, y);
            y += titleLines.length * 10 + 4;

            // Hook
            if (pdfHook) {
                pdf.setFont("helvetica", "italic");
                pdf.setFontSize(13);
                pdf.setTextColor(180, 120, 30);
                const hookLines = pdf.splitTextToSize(pdfHook, contentWidth) as string[];
                addNewPageIfNeeded(hookLines.length * 6 + 4);
                pdf.text(hookLines, marginLeft, y);
                y += hookLines.length * 6 + 4;
            }

            // Description
            if (pdfDescription) {
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(10);
                pdf.setTextColor(100, 100, 100);
                const descLines = pdf.splitTextToSize(pdfDescription, contentWidth) as string[];
                addNewPageIfNeeded(descLines.length * 5 + 4);
                pdf.text(descLines, marginLeft, y);
                y += descLines.length * 5 + 4;
            }

            // Separator line
            addNewPageIfNeeded(8);
            pdf.setDrawColor(200, 200, 200);
            pdf.line(marginLeft, y, pageWidth - marginRight, y);
            y += 5;

            // Extract and render metadata block from content start
            const contentLines = sanitizeContentForPdf(normalizeMarkdown(pdfContent), pdfTitle).split("\n");
            let contentStartIndex = 0;
            const metadataLines: string[] = [];

            // Collect metadata lines from the beginning (lines matching "- **Key:** Value")
            for (let m = 0; m < contentLines.length; m++) {
                const trimmed = contentLines[m].trim();
                if (trimmed === "") {
                    // Skip blank lines at the start or between metadata
                    if (metadataLines.length > 0) {
                        contentStartIndex = m + 1;
                        break;
                    }
                    contentStartIndex = m + 1;
                    continue;
                }
                if (/^[-*]\s+\*\*[^*]+\*\*/.test(trimmed)) {
                    metadataLines.push(trimmed);
                    contentStartIndex = m + 1;
                } else {
                    break;
                }
            }

            // Render metadata as a compact gray block
            if (metadataLines.length > 0) {
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(8.5);
                pdf.setTextColor(120, 120, 120);

                for (const metaLine of metadataLines) {
                    // Clean: remove leading "- " and markdown bold markers
                    const cleaned = metaLine
                        .replace(/^[-*]\s+/, "")
                        .replace(/\*\*(.+?)\*\*/g, "$1");
                    const wrapped = pdf.splitTextToSize(cleaned, contentWidth) as string[];
                    addNewPageIfNeeded(wrapped.length * 4 + 1);
                    pdf.text(wrapped, marginLeft, y);
                    y += wrapped.length * 4 + 1;
                }
                y += 2; // Gap between metadata and body content
            }

            // Extract glossary section from content (## Glosario or ## Glosario Técnico)
            const glossaryLines: string[] = [];
            let glossaryStartIdx = -1;
            for (let g = contentStartIndex; g < contentLines.length; g++) {
                const trimmed = contentLines[g].trim();
                if (/^##\s+Glosario/i.test(trimmed)) {
                    glossaryStartIdx = g;
                    continue;
                }
                if (glossaryStartIdx >= 0) {
                    // Stop at next ## heading or end of content
                    if (/^##\s+/.test(trimmed) && !/^###/.test(trimmed)) {
                        break;
                    }
                    if (trimmed !== "") {
                        glossaryLines.push(trimmed);
                    }
                }
            }

            // Extract and skip references/bibliography sections
            let referencesStartIdx = -1;
            for (let ref = contentStartIndex; ref < contentLines.length; ref++) {
                const trimmed = contentLines[ref].trim();
                if (/^##\s+(Referencias|Bibliografía|Fuentes|Fuentes Consultadas|Sources|References)/i.test(trimmed)) {
                    referencesStartIdx = ref;
                    continue;
                }
                if (referencesStartIdx >= 0) {
                    // Stop at next ## heading or end of content
                    if (/^##\s+/.test(trimmed) && !/^###/.test(trimmed)) {
                        break;
                    }
                }
            }

            // Extract disclaimer line (starts with "Este artículo fue elaborado")
            let disclaimerText = "";
            const disclaimerFilteredLines: number[] = [];
            for (let d = contentStartIndex; d < contentLines.length; d++) {
                const trimmed = contentLines[d].trim();
                if (/^(Este artículo fue elaborado|este artículo fue elaborado)/i.test(cleanInline(trimmed))) {
                    disclaimerText = cleanInline(trimmed);
                    disclaimerFilteredLines.push(d);
                }
            }

            // Build set of line indices to skip (glossary + references + disclaimer)
            const skipLines = new Set<number>();
            if (glossaryStartIdx >= 0) {
                for (let s = glossaryStartIdx; s < contentLines.length; s++) {
                    const trimmed = contentLines[s].trim();
                    if (s > glossaryStartIdx && /^##\s+/.test(trimmed) && !/^###/.test(trimmed)) {
                        break;
                    }
                    skipLines.add(s);
                }
            }
            if (referencesStartIdx >= 0) {
                for (let s = referencesStartIdx; s < contentLines.length; s++) {
                    const trimmed = contentLines[s].trim();
                    if (s > referencesStartIdx && /^##\s+/.test(trimmed) && !/^###/.test(trimmed)) {
                        break;
                    }
                    skipLines.add(s);
                }
            }
            for (const d of disclaimerFilteredLines) {
                skipLines.add(d);
            }

            // Parse and render markdown content (skip metadata already rendered above)
            const lines = contentLines;
            let i = contentStartIndex;
            let lastElementType: "heading" | "paragraph" | "list" | "table" | "empty" | "none" = "none";
            while (i < lines.length) {
                // Skip glossary and disclaimer lines (rendered separately)
                if (skipLines.has(i)) {
                    i++;
                    continue;
                }
                const rawLine = lines[i];
                const line = rawLine.trimEnd();

                // Detect table: lines starting with |
                if (line.startsWith("|")) {
                    const tableLines: string[] = [];
                    while (i < lines.length && lines[i].trimEnd().startsWith("|")) {
                        tableLines.push(lines[i].trimEnd());
                        i++;
                    }
                    // Anchor spacing: extra gap if table follows heading directly
                    if (lastElementType === "heading") {
                        y += 3;
                    }
                    renderTable(tableLines);
                    lastElementType = "table";
                    continue;
                }

                if (line.startsWith("### ")) {
                    const text = cleanInline(line.slice(4));
                    pdf.setFont("helvetica", "bold");
                    pdf.setFontSize(13);
                    pdf.setTextColor(30, 30, 30);
                    const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
                    // Extra breathing room before heading (only if preceded by content)
                    if (lastElementType !== "empty" && lastElementType !== "none") {
                        y += 3;
                    }
                    // Orphan control: heading + at least 20mm for body content
                    addNewPageIfNeeded(wrapped.length * 6 + 2 + 20);
                    pdf.text(wrapped, marginLeft, y);
                    y += wrapped.length * 6 + 2;
                    lastElementType = "heading";
                } else if (line.startsWith("## ")) {
                    const text = cleanInline(line.slice(3));
                    pdf.setFont("helvetica", "bold");
                    pdf.setFontSize(15);
                    pdf.setTextColor(30, 30, 30);
                    const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
                    // Extra breathing room before heading (only if preceded by content)
                    if (lastElementType !== "empty" && lastElementType !== "none") {
                        y += 3;
                    }
                    // Orphan control: heading + at least 20mm for body content
                    addNewPageIfNeeded(wrapped.length * 7 + 2 + 20);
                    pdf.text(wrapped, marginLeft, y);
                    y += wrapped.length * 7 + 2;
                    lastElementType = "heading";
                } else if (line.startsWith("# ")) {
                    const text = cleanInline(line.slice(2));
                    pdf.setFont("helvetica", "bold");
                    pdf.setFontSize(18);
                    pdf.setTextColor(30, 30, 30);
                    const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
                    // Extra breathing room before heading (only if preceded by content)
                    if (lastElementType !== "empty" && lastElementType !== "none") {
                        y += 3;
                    }
                    // Orphan control: heading + at least 20mm for body content
                    addNewPageIfNeeded(wrapped.length * 8 + 4 + 20);
                    pdf.text(wrapped, marginLeft, y);
                    y += wrapped.length * 8 + 4;
                    lastElementType = "heading";
                } else if (/^[-*] /.test(line)) {
                    // Anchor spacing: extra gap if list follows heading directly
                    if (lastElementType === "heading") {
                        y += 3;
                    }
                    const text = cleanInline(line.slice(2));
                    pdf.setFont("helvetica", "normal");
                    pdf.setFontSize(11);
                    pdf.setTextColor(50, 50, 50);
                    const bulletIndent = marginLeft + 4;
                    const bulletWidth = contentWidth - 4;
                    const wrapped = pdf.splitTextToSize(`• ${text}`, bulletWidth) as string[];
                    addNewPageIfNeeded(wrapped.length * 5.5 + 2);
                    pdf.text(wrapped, bulletIndent, y);
                    y += wrapped.length * 5.5 + 2;
                    // End-of-list gap
                    const nextLine = (i + 1 < lines.length) ? lines[i + 1].trimEnd() : "";
                    if (!(/^[-*] /.test(nextLine) || /^\d+\. /.test(nextLine)) && nextLine.trim() !== "") {
                        y += 1.5;
                    }
                    lastElementType = "list";
                } else if (/^\d+\. /.test(line)) {
                    // Anchor spacing: extra gap if list follows heading directly
                    if (lastElementType === "heading") {
                        y += 3;
                    }
                    const text = cleanInline(line.replace(/^\d+\. /, ""));
                    const num = line.match(/^(\d+)\./)?.[1] ?? "";
                    pdf.setFont("helvetica", "normal");
                    pdf.setFontSize(11);
                    pdf.setTextColor(50, 50, 50);
                    const bulletIndent = marginLeft + 4;
                    const bulletWidth = contentWidth - 4;
                    const wrapped = pdf.splitTextToSize(`${num}. ${text}`, bulletWidth) as string[];
                    addNewPageIfNeeded(wrapped.length * 5.5 + 2);
                    pdf.text(wrapped, bulletIndent, y);
                    y += wrapped.length * 5.5 + 2;
                    // End-of-list gap
                    const nextLine = (i + 1 < lines.length) ? lines[i + 1].trimEnd() : "";
                    if (!(/^[-*] /.test(nextLine) || /^\d+\. /.test(nextLine)) && nextLine.trim() !== "") {
                        y += 1.5;
                    }
                    lastElementType = "list";
                } else if (line.trim() === "") {
                    y += 2.5;
                    lastElementType = "empty";
                } else {
                    const text = cleanInline(line);
                    pdf.setFont("helvetica", "normal");
                    pdf.setFontSize(11);
                    pdf.setTextColor(50, 50, 50);
                    const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
                    addNewPageIfNeeded(wrapped.length * 5.5 + 2);
                    pdf.text(wrapped, marginLeft, y);
                    y += wrapped.length * 5.5 + 2;
                    lastElementType = "paragraph";
                }
                i++;
            }

            // Render disclaimer in italic gray (before glossary)
            if (disclaimerText) {
                y += 6;
                pdf.setFont("helvetica", "italic");
                pdf.setFontSize(9);
                pdf.setTextColor(130, 130, 130);
                const disclaimerWrapped = pdf.splitTextToSize(disclaimerText, contentWidth) as string[];
                addNewPageIfNeeded(disclaimerWrapped.length * 4.5 + 4);
                pdf.text(disclaimerWrapped, marginLeft, y);
                y += disclaimerWrapped.length * 4.5 + 4;
            }

            // Render glossary as footer section on the last page
            if (glossaryLines.length > 0) {
                y += 4;
                // Glossary title
                pdf.setFont("helvetica", "bold");
                pdf.setFontSize(9);
                pdf.setTextColor(100, 100, 100);
                addNewPageIfNeeded(8);
                pdf.text("Glosario", marginLeft, y);
                y += 6;

                // Thin separator line
                pdf.setDrawColor(200, 200, 200);
                pdf.line(marginLeft, y, pageWidth - marginRight, y);
                y += 3;

                // Glossary entries in small gray text
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(8);
                pdf.setTextColor(120, 120, 120);
                for (const gl of glossaryLines) {
                    const cleaned = gl.replace(/^[-*]\s+/, "").replace(/\*\*(.+?)\*\*/g, "$1");
                    const wrapped = pdf.splitTextToSize(cleaned, contentWidth) as string[];
                    addNewPageIfNeeded(wrapped.length * 3.5 + 1);
                    pdf.text(wrapped, marginLeft, y);
                    y += wrapped.length * 3.5 + 1;
                }
            }

            const slug = pdfTitle
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "")
                .substring(0, 50);
            pdf.save(`blog-${slug}.pdf`);

            toast.success("PDF descargado", {
                description: `Se descargó "${pdfTitle}" como PDF.`,
            });
        } catch (err) {
            console.error("Error generating PDF:", err);
            toast.error("Error al generar PDF", {
                description: err instanceof Error ? err.message : "Error desconocido",
            });
        } finally {
            setIsDownloadingPdf(false);
        }
    };

    // Loading state
    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
            </div>
        );
    }

    // Error state
    if (error || !blog) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
                <p className="text-destructive">{error || "Blog no encontrado"}</p>
                <Button variant="outline" onClick={onBack}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Volver a la biblioteca
                </Button>
            </div>
        );
    }

    const currentStatus = blog.status as BlogStatus;
    const transitions = statusTransitions[currentStatus] || [];

    return (
        <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex flex-col gap-4 sm:gap-6 p-4 sm:p-6"
        >
            {/* Header bar */}
            <div className="flex flex-wrap justify-between items-center gap-3">
                <Button variant="ghost" onClick={onBack}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Volver a la biblioteca
                </Button>
                <div className="flex flex-col sm:flex-row flex-wrap items-center gap-2">
                    {/* Status badge */}
                    <Badge variant={statusMap[currentStatus]?.variant ?? "draft"}>
                        {statusIcons[currentStatus]}
                        <span className="ml-1">{statusMap[currentStatus]?.label ?? "Borrador"}</span>
                    </Badge>

                    {/* Status transition buttons */}
                    {transitions.map((t) => (
                        <Button
                            key={t.next}
                            variant="outline"
                            size="sm"
                            onClick={() => handleChangeStatus(t.next)}
                            disabled={isChangingStatus}
                        >
                            {isChangingStatus ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                statusIcons[t.next]
                            )}
                            <span className="ml-1.5">{t.label}</span>
                        </Button>
                    ))}

                    {/* Separator */}
                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Blog topic data button */}
                    <Button variant="outline" size="sm" onClick={handleShowTopic}>
                        <Database className="h-4 w-4 mr-1.5" />
                        Propuesta
                    </Button>

                    {/* Download PDF button */}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDownloadPdf}
                        disabled={isDownloadingPdf}
                    >
                        {isDownloadingPdf ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                        ) : (
                            <Download className="h-4 w-4 mr-1.5" />
                        )}
                        PDF
                    </Button>

                    {/* Delete button (only for archived blogs) */}
                    {currentStatus === "archived" && (
                        <>
                            <div className="w-px h-6 bg-border mx-1" />
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setShowDeleteModal(true)}
                                className="text-destructive border-destructive/30 hover:bg-destructive/5 hover:text-destructive"
                            >
                                <Trash2 className="h-4 w-4 mr-1.5" />
                                Eliminar
                            </Button>
                        </>
                    )}

                    {/* Edit/Preview toggle (only for drafts) */}
                    {isDraft && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsPreview(!isPreview)}
                        >
                            {isPreview ? (
                                <>
                                    <Edit3 className="h-4 w-4 mr-1.5" />
                                    Editar
                                </>
                            ) : (
                                <>
                                    <Eye className="h-4 w-4 mr-1.5" />
                                    Vista previa
                                </>
                            )}
                        </Button>
                    )}

                    {/* Save button (only when editing draft) */}
                    {isEditing && (
                        <Button
                            variant="neon"
                            size="sm"
                            onClick={handleSaveContent}
                            disabled={isSaving}
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                                    Guardando...
                                </>
                            ) : (
                                <>
                                    <Save className="h-4 w-4 mr-1.5" />
                                    Guardar cambios
                                </>
                            )}
                        </Button>
                    )}
                </div>
            </div>

            {/* Blog content */}
            <Card className="max-w-4xl mx-auto w-full px-2 sm:px-0">
                <CardHeader>
                    <CardTitle>
                        {isEditing ? "Editar Blog" : "Vista Previa del Blog"}
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-6">
                    {isEditing ? (
                        /* === EDIT MODE === */
                        <>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="detail-title">Título</Label>
                                <Input
                                    id="detail-title"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className="text-lg font-bold"
                                />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="detail-hook">Gancho</Label>
                                <Input
                                    id="detail-hook"
                                    value={hook}
                                    onChange={(e) => setHook(e.target.value)}
                                    className="text-hook"
                                />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="detail-description">Descripción</Label>
                                <Textarea
                                    id="detail-description"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    rows={2}
                                />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="detail-content">Contenido (Markdown)</Label>
                                <Textarea
                                    id="detail-content"
                                    value={content}
                                    onChange={(e) => setContent(e.target.value)}
                                    rows={20}
                                    className="font-mono text-sm"
                                />
                            </div>
                        </>
                    ) : (
                        /* === PREVIEW MODE === */
                        <div>
                            <div className="mb-6">
                                <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-2">
                                    {isDraft ? title : blog.title}
                                </h1>
                                {(isDraft ? hook : blog.hook) && (
                                    <p className="text-lg text-hook italic mb-3">
                                        {isDraft ? hook : blog.hook}
                                    </p>
                                )}
                                <p className="text-sm text-foreground-muted">
                                    {isDraft ? description : blog.description}
                                </p>
                            </div>
                            <div className="border-t border-border pt-6">
                                <div className="max-w-none">
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            h1: ({ children }) => <h1 className="text-2xl font-bold text-foreground mt-8 mb-3 first:mt-0">{children}</h1>,
                                            h2: ({ children }) => <h2 className="text-xl font-bold text-foreground mt-7 mb-3">{children}</h2>,
                                            h3: ({ children }) => <h3 className="text-lg font-semibold text-foreground mt-6 mb-2">{children}</h3>,
                                            h4: ({ children }) => <h4 className="text-base font-semibold text-foreground mt-5 mb-2">{children}</h4>,
                                            p: ({ children }) => <p className="text-foreground mb-4 leading-relaxed">{children}</p>,
                                            ul: ({ children }) => <ul className="list-disc pl-6 mb-4 space-y-1.5 text-foreground">{children}</ul>,
                                            ol: ({ children }) => <ol className="list-decimal pl-6 mb-4 space-y-1.5 text-foreground">{children}</ol>,
                                            li: ({ children }) => <li className="pl-1 leading-relaxed">{children}</li>,
                                            strong: ({ children }) => <span className="font-semibold text-foreground">{children}</span>,
                                            em: ({ children }) => <em className="italic">{children}</em>,
                                            blockquote: ({ children }) => (
                                                <blockquote className="border-l-4 border-primary pl-4 py-2 my-4 bg-surface-green rounded-r-lg">
                                                    {children}
                                                </blockquote>
                                            ),
                                            a: ({ href, children }) => (
                                                <a href={href} className="text-primary underline hover:text-primary-hover transition-colors" target="_blank" rel="noopener noreferrer">{children}</a>
                                            ),
                                            hr: () => <hr className="my-6 border-border" />,
                                            code: ({ children, className }) => {
                                                const isBlock = className?.includes("language-");
                                                return isBlock ? (
                                                    <code className={`block bg-background-secondary rounded-lg p-4 my-4 text-sm font-mono text-foreground overflow-x-auto ${className ?? ""}`}>{children}</code>
                                                ) : (
                                                    <code className="bg-background-secondary text-foreground px-1.5 py-0.5 rounded text-sm font-mono">{children}</code>
                                                );
                                            },
                                            pre: ({ children }) => <pre className="my-4">{children}</pre>,
                                            table: ({ children }) => (
                                                <div className="overflow-x-auto my-4">
                                                    <table className="w-full border-collapse">{children}</table>
                                                </div>
                                            ),
                                            thead: ({ children }) => <thead className="bg-surface-green">{children}</thead>,
                                            th: ({ children }) => <th className="border border-border px-3 py-2 text-left font-semibold text-foreground text-sm">{children}</th>,
                                            td: ({ children }) => <td className="border border-border px-3 py-2 text-foreground text-sm">{children}</td>,
                                        }}
                                    >
                                        {isDraft ? content : blog.content}
                                    </ReactMarkdown>
                                </div>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Blog Topic Modal */}
            <Modal
                isOpen={showTopicModal}
                onClose={() => setShowTopicModal(false)}
                title="Datos de la Propuesta (blogs_topic)"
            >
                {isLoadingTopic ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : topicData ? (
                    <div className="flex flex-col gap-4">
                        <div>
                            <Label className="text-xs text-foreground-muted">Título</Label>
                            <p className="text-sm font-medium">{topicData.title}</p>
                        </div>
                        <div>
                            <Label className="text-xs text-foreground-muted">Descripción</Label>
                            <p className="text-sm">{topicData.description}</p>
                        </div>
                        <div>
                            <Label className="text-xs text-foreground-muted">Gancho</Label>
                            <p className="text-sm italic text-hook">{topicData.hook}</p>
                        </div>
                        <div>
                            <Label className="text-xs text-foreground-muted">Keywords</Label>
                            <div className="flex flex-wrap gap-1.5 mt-1">
                                {topicData.keywords.split(",").map((kw, i) => (
                                    <span
                                        key={i}
                                        className="text-xs px-2 py-0.5 rounded-full bg-surface-green text-foreground"
                                    >
                                        {kw.trim()}
                                    </span>
                                ))}
                            </div>
                        </div>
                        <div>
                            <Label className="text-xs text-foreground-muted">Fecha de creación</Label>
                            <p className="text-sm">
                                {new Date(topicData.created_at).toLocaleDateString("es-MX", {
                                    year: "numeric",
                                    month: "long",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                })}
                            </p>
                        </div>
                    </div>
                ) : (
                    <p className="text-sm text-foreground-muted py-4">
                        No se encontraron datos de la propuesta para este blog.
                    </p>
                )}
            </Modal>
            {/* Delete Confirmation Modal */}
            <Modal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                title="Eliminar blog"
            >
                <div className="flex flex-col gap-4">
                    <p className="text-sm">
                        ¿Estás seguro de que deseas eliminar permanentemente el blog{" "}
                        <strong>&quot;{blog.title}&quot;</strong>? Esta acción no se puede deshacer.
                    </p>
                    <div className="flex justify-end gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setShowDeleteModal(false)}
                            disabled={isDeleting}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleDeleteBlog}
                            disabled={isDeleting}
                            className="text-destructive border-destructive/30 hover:bg-destructive/5 hover:text-destructive"
                        >
                            {isDeleting ? (
                                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                            ) : (
                                <Trash2 className="h-4 w-4 mr-1.5" />
                            )}
                            {isDeleting ? "Eliminando..." : "Eliminar permanentemente"}
                        </Button>
                    </div>
                </div>
            </Modal>
        </motion.div>
    );
}
