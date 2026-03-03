/**
 * Layout Intelligence Engine
 * Post-processing module that validates and corrects slide layout_type values
 * according to business rules. Does NOT modify slide content, only layout_type.
 */

import type { Slide, SlideLayoutType } from './agromax-slides';

// ─── Content-based layout selection ─────────────────────────────────────────

/**
 * Analyzes a slide's body_text and returns the most appropriate layout
 * with a confidence score (0–1).
 */
export function scoreLayoutMatch(slide: Slide): { layout: SlideLayoutType; confidence: number } {
    const text = (slide.body_text ?? '').toLowerCase();
    const wordCount = text.trim().split(/\s+/).filter(Boolean).length;

    // Stat-focus: percentages or prominent numbers
    const hasNumbers = /\d+%|\d+\s*(kg|g|mg|ml|l|ha|m2|cm|mm|°c|kcal|ufc|cfu|ppm|ui|iu)|\b\d{2,}\b/.test(text);
    if (hasNumbers) {
        return { layout: 'stat-focus', confidence: 0.85 };
    }

    // Callout-focus: educational keywords
    const educationalKeywords = ['importante', 'clave', 'critico', 'crítico', 'fundamental', 'esencial', 'recuerda', 'atención', 'atencion', 'nota'];
    if (educationalKeywords.some(kw => text.includes(kw))) {
        return { layout: 'callout-focus', confidence: 0.8 };
    }

    // Comparison: contrast words
    const comparisonKeywords = [' vs ', ' vs.', 'contra ', 'mientras que', 'en cambio', 'por otro lado', 'a diferencia'];
    if (comparisonKeywords.some(kw => text.includes(kw))) {
        return { layout: 'comparison', confidence: 0.8 };
    }

    // Minimal: short body text
    if (wordCount < 20) {
        return { layout: 'minimal', confidence: 0.7 };
    }

    // Default
    return { layout: 'split', confidence: 0.5 };
}

/**
 * Selects the best layout for a slide based on its content.
 * Used internally by enforceLayouts to decide replacement layouts.
 */
function selectByContent(slide: Slide): SlideLayoutType {
    return scoreLayoutMatch(slide).layout;
}

// ─── Anti-monotony helpers ───────────────────────────────────────────────────

/** All valid layout types except 'hero' (reserved for slide 1). */
const NON_HERO_LAYOUTS: SlideLayoutType[] = [
    'split',
    'stat-focus',
    'callout-focus',
    'comparison',
    'minimal',
];

/**
 * Returns the best alternative layout for a slide that must differ from
 * the previous slide's layout.
 */
function bestAlternative(slide: Slide, forbidden: SlideLayoutType): SlideLayoutType {
    const contentBased = selectByContent(slide);
    if (contentBased !== forbidden) return contentBased;

    // Fall back to the first layout that is not forbidden
    const fallback = NON_HERO_LAYOUTS.find(l => l !== forbidden);
    return fallback ?? 'split';
}

// ─── Main enforcement function ───────────────────────────────────────────────

/**
 * Validates and corrects the layout_type of each slide according to
 * business rules. Returns a new array with corrected slides (content unchanged).
 *
 * Rules applied in order:
 * 1. Slide 1 is always 'hero'
 * 2. Last slide is always 'minimal' or 'callout-focus'
 * 3. Anti-monotony: no two consecutive slides share the same layout
 * 4. Visual anchor: exactly 1 slide in positions 2–3 has 'stat-focus' or 'callout-focus' (carrusel 4+)
 * 5. Content-based selection for slides without a correct layout
 * 6. Imagen mode: only enforce hero on slide 1, skip other rules
 * 7. Quiz interactivo: slide 2 = callout-focus, slide 3 = stat-focus, last = minimal
 */
export function enforceLayouts(
    slides: Slide[],
    postType: 'carrusel' | 'imagen',
    narrativeType?: string,
): Slide[] {
    if (!slides || slides.length === 0) return slides;

    // Work on a shallow copy so we don't mutate the original objects
    let result: Slide[] = slides.map(s => ({ ...s }));

    // ── Rule 6: Imagen mode ──────────────────────────────────────────────────
    if (postType === 'imagen') {
        result[0].layout_type = 'hero';
        return result;
    }

    // ── Rule 1: Slide 1 always hero ──────────────────────────────────────────
    result[0].layout_type = 'hero';

    // ── Rule 7: Quiz interactivo ─────────────────────────────────────────────
    if (narrativeType === 'interactivo') {
        if (result.length > 1) result[1].layout_type = 'callout-focus'; // slide 2
        if (result.length > 2) result[2].layout_type = 'stat-focus';    // slide 3
        result[result.length - 1].layout_type = 'minimal';              // last slide
    }

    // ── Rule 2: Last slide is minimal or callout-focus ───────────────────────
    const last = result[result.length - 1];
    if (last.layout_type !== 'minimal' && last.layout_type !== 'callout-focus') {
        last.layout_type = 'minimal';
    }

    // ── Rule 4: Visual anchor for carrusel with 4+ slides ───────────────────
    if (postType === 'carrusel' && result.length >= 4) {
        // Positions 2 and 3 (0-indexed: 1 and 2)
        const anchorLayouts: SlideLayoutType[] = ['stat-focus', 'callout-focus'];
        const anchorIndices = [1, 2].filter(i => i < result.length);

        const hasAnchor = anchorIndices.some(i => anchorLayouts.includes(result[i].layout_type));

        if (!hasAnchor) {
            // Assign stat-focus to the slide with more numbers in body_text
            const countNumbers = (text: string) => (text.match(/\d+/g) ?? []).length;
            const scores = anchorIndices.map(i => ({
                index: i,
                count: countNumbers(result[i].body_text ?? ''),
            }));
            const best = scores.reduce((a, b) => (b.count >= a.count ? b : a));
            result[best.index].layout_type = 'stat-focus';
        }
    }

    // ── Rule 3: Anti-monotony (slides 1..n) ─────────────────────────────────
    for (let i = 1; i < result.length; i++) {
        if (result[i].layout_type === result[i - 1].layout_type) {
            result[i].layout_type = bestAlternative(result[i], result[i - 1].layout_type);
        }
    }

    return result;
}
