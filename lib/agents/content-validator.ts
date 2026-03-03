import type { Slide } from './agromax-slides';

/**
 * Resultado de validación de completitud de contenido
 */
export type ValidationResult = {
  overallScore: number; // 0-100
  slideScores: Array<{
    slideNumber: number;
    score: number;
    issues: string[];
  }>;
  passed: boolean; // true si overallScore >= 80
};

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Cuenta palabras en un string */
function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Detecta si el texto contiene métricas o porcentajes */
function hasMetrics(text: string): boolean {
  // Números con %, ratios como 6:1, valores numéricos con unidades
  return /\d+\s*%|\d+:\d+|\d+\.\d+|\b\d{2,}\b/.test(text);
}

/** Detecta si las métricas/porcentajes tienen explicación cercana */
function metricsHaveExplanation(text: string): boolean {
  // Busca patrones como "X% (lo que significa...)", "relación 6:1 (indica...)", etc.
  // También acepta si hay paréntesis explicativos cerca de números
  const metricWithExplanation = /\d[\d\s]*[%:]\d*\s*\([^)]+\)|\([^)]*\d[^)]*\)/;
  const explanatoryWords = /significa|indica|equivale|representa|es decir|o sea|lo que|que implica|corresponde/i;
  return metricWithExplanation.test(text) || (hasMetrics(text) && explanatoryWords.test(text));
}

/** Detecta si el texto contiene siglas (2-5 letras mayúsculas consecutivas) */
function hasAcronyms(text: string): boolean {
  return /\b[A-ZÁÉÍÓÚÑ]{2,5}\b/.test(text);
}

/** Detecta si las siglas tienen explicación */
function acronymsHaveExplanation(text: string): boolean {
  // Busca patrón: SIGLA (explicación) o SIGLA - explicación
  return /\b[A-ZÁÉÍÓÚÑ]{2,5}\b\s*[\(\-–]/.test(text);
}

/** Detecta frases que referencian contenido externo */
function hasExternalReferences(text: string): boolean {
  const patterns = [
    /como vimos/i,
    /en el video anterior/i,
    /según la transcripci[oó]n/i,
    /slide anterior/i,
    /como mencionamos/i,
    /como dijimos/i,
    /como explicamos/i,
    /en el slide pasado/i,
    /anteriormente vimos/i,
    /recordemos que/i,
  ];
  return patterns.some(p => p.test(text));
}

/** Detecta si hay referencias a slides anteriores */
function hasPreviousSlideReferences(text: string): boolean {
  const patterns = [
    /slide anterior/i,
    /como mencionamos/i,
    /como dijimos/i,
    /como explicamos/i,
    /en el slide pasado/i,
    /anteriormente vimos/i,
  ];
  return patterns.some(p => p.test(text));
}

/** Detecta si hay al menos 1 dato concreto (número, porcentaje, nombre técnico) */
function hasConcreteData(text: string): boolean {
  // Números, porcentajes, o palabras técnicas (mayúscula inicial en medio de oración, siglas)
  return /\d+|\b[A-ZÁÉÍÓÚÑ]{2,5}\b|[A-Z][a-záéíóúñ]{3,}(?:\s[A-Z][a-záéíóúñ]{3,})+/.test(text);
}

/** Detecta si hay frase de acción o recomendación */
function hasActionPhrase(text: string): boolean {
  const patterns = [
    /recomend/i,
    /aseg[uú]rate/i,
    /implementa/i,
    /aplica/i,
    /considera/i,
    /evita/i,
    /usa\b/i,
    /utiliza/i,
    /verifica/i,
    /revisa/i,
    /monitorea/i,
    /optimiza/i,
    /mejora\b/i,
    /debes/i,
    /deberías/i,
    /es importante/i,
    /es clave/i,
    /es fundamental/i,
    /te recomendamos/i,
    /acción:/i,
    /tip:/i,
    /consejo:/i,
  ];
  return patterns.some(p => p.test(text));
}

// ─── Evaluación por slide ────────────────────────────────────────────────────

function evaluateSlide(slide: Slide): { score: number; issues: string[] } {
  const issues: string[] = [];
  let score = 0;

  const bodyText = slide.body_text ?? '';
  const headline = slide.headline ?? '';
  const fullText = `${headline} ${bodyText}`;

  // ── 1. CLARIDAD (25 pts) ──────────────────────────────────────────────────
  const bodyWords = wordCount(bodyText);
  const headlineWords = wordCount(headline);

  if (bodyWords < 40) {
    score += 15;
  } else if (bodyWords < 60) {
    score += 8;
    issues.push(`body_text tiene ${bodyWords} palabras (entre 40-60). Considerar reducir.`);
  } else {
    score += 0;
    issues.push(`body_text excede 40 palabras (tiene ${bodyWords}). Considerar dividir en 2 slides.`);
  }

  if (headlineWords <= 10) {
    score += 10;
  } else {
    score += 5;
    issues.push(`headline tiene ${headlineWords} palabras (más de 10). Considerar acortar.`);
  }

  // ── 2. CONTEXTO (25 pts) ──────────────────────────────────────────────────
  const textHasMetrics = hasMetrics(fullText);
  const textHasAcronyms = hasAcronyms(fullText);

  if (!textHasMetrics && !textHasAcronyms) {
    // No hay métricas ni siglas → full score
    score += 25;
  } else {
    if (textHasMetrics) {
      if (metricsHaveExplanation(fullText)) {
        score += 15;
      } else {
        score += 0;
        // Extraer la métrica sin explicación para el mensaje
        const metricMatch = fullText.match(/(\d+\s*%|\d+:\d+|\b\d{2,}\b)/);
        const metricStr = metricMatch ? metricMatch[1] : 'métrica detectada';
        issues.push(`La métrica "${metricStr}" no tiene explicación. Agregar contexto entre paréntesis.`);
      }
    } else {
      score += 15; // No hay métricas, no penalizar
    }

    if (textHasAcronyms) {
      if (acronymsHaveExplanation(fullText)) {
        score += 10;
      } else {
        score += 0;
        const acronymMatch = fullText.match(/\b([A-ZÁÉÍÓÚÑ]{2,5})\b/);
        const acronymStr = acronymMatch ? acronymMatch[1] : 'sigla detectada';
        issues.push(`La sigla "${acronymStr}" no tiene explicación. Agregar (significado).`);
      }
    } else {
      score += 10; // No hay siglas, no penalizar
    }
  }

  // ── 3. INDEPENDENCIA (25 pts) ─────────────────────────────────────────────
  if (!hasExternalReferences(fullText)) {
    score += 15;
  } else {
    score += 0;
    issues.push(`Contiene referencias a contenido externo ("como vimos", "en el video anterior", etc.). El slide debe ser autoexplicativo.`);
  }

  if (!hasPreviousSlideReferences(fullText)) {
    score += 10;
  } else {
    score += 0;
    issues.push(`Contiene referencias a slides anteriores ("slide anterior", "como mencionamos", etc.).`);
  }

  // ── 4. VALOR EDUCATIVO (25 pts) ───────────────────────────────────────────
  if (hasConcreteData(fullText)) {
    score += 15;
  } else {
    score += 0;
    issues.push(`No contiene datos concretos (números, porcentajes, nombres técnicos). Agregar al menos 1 dato específico.`);
  }

  if (hasActionPhrase(fullText)) {
    score += 10;
  } else {
    score += 0;
    issues.push(`No contiene frase de acción o recomendación. Agregar una recomendación práctica.`);
  }

  return { score: Math.min(100, score), issues };
}

// ─── Función principal ───────────────────────────────────────────────────────

/**
 * Evalúa la completitud y calidad de cada slide con un score 0-100.
 */
export function validateContentCompleteness(
  slides: Slide[],
  postType: 'carrusel' | 'imagen',
  narrativeType?: string
): ValidationResult {
  if (!slides || slides.length === 0) {
    return {
      overallScore: 0,
      slideScores: [],
      passed: false,
    };
  }

  const slideScores = slides.map(slide => {
    const { score, issues } = evaluateSlide(slide);
    return {
      slideNumber: slide.slide_number,
      score,
      issues,
    };
  });

  const overallScore =
    Math.round(
      slideScores.reduce((sum, s) => sum + s.score, 0) / slideScores.length
    );

  return {
    overallScore,
    slideScores,
    passed: overallScore >= 80,
  };
}

// ─── Función auxiliar ────────────────────────────────────────────────────────

/**
 * Retorna lista de sugerencias legibles basadas en los issues encontrados.
 */
export function getImprovementSuggestions(result: ValidationResult): string[] {
  const suggestions: string[] = [];

  for (const slideScore of result.slideScores) {
    for (const issue of slideScore.issues) {
      suggestions.push(`Slide ${slideScore.slideNumber}: ${issue}`);
    }
  }

  return suggestions;
}
