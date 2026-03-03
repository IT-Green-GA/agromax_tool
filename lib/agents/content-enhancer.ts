/**
 * Content Context Enhancer para slides de Instagram
 *
 * Módulo de post-procesamiento que detecta métricas, proporciones y afirmaciones
 * incompletas en slides y agrega contexto educativo automáticamente.
 *
 * NO hace llamadas a OpenAI — procesamiento local puro.
 */

import type { Slide } from './agromax-slides';

// ---------------------------------------------------------------------------
// Diccionario de siglas ganaderas
// ---------------------------------------------------------------------------

const SIGLAS_GANADERAS: Record<string, string> = {
  CC: 'Condicion Corporal',
  GDR: 'Grado de Desarrollo Reproductivo',
  EPP: 'Edad al Primer Parto',
  IEP: 'Intervalo Entre Partos',
  PA2P: 'Peso Ajustado a 2 Partos',
  BEN: 'Balance Energetico Negativo',
  IATF: 'Inseminacion Artificial a Tiempo Fijo',
  PGF2alpha: 'Prostaglandina F2 alfa',
  GnRH: 'Hormona Liberadora de Gonadotropinas',
  CE: 'Cipionato de Estradiol',
};

// ---------------------------------------------------------------------------
// Helper: detectar si una métrica ya tiene contexto explicativo
// ---------------------------------------------------------------------------

/**
 * Verifica si en los 50 caracteres que siguen a `metric` dentro de `text`
 * ya existe alguna palabra explicativa.
 */
export function hasContext(text: string, metric: string): boolean {
  const idx = text.indexOf(metric);
  if (idx === -1) return false;

  const after = text.slice(idx + metric.length, idx + metric.length + 50).toLowerCase();
  const contextWords = [
    'significa',
    'indica',
    'es decir',
    'lo que',
    'permite',
    'implica',
    'quiere decir',
  ];

  return contextWords.some((word) => after.includes(word));
}

// ---------------------------------------------------------------------------
// Transformación 1: proporciones X:Y
// ---------------------------------------------------------------------------

const RATIO_REGEX = /\b(\d+):(\d+)\b/g;

function enhanceRatios(text: string, headline: string, transcriptionContext?: string): string {
  let result = text;

  const matches = [...text.matchAll(RATIO_REGEX)];
  for (const match of matches) {
    const ratio = match[0]; // e.g. "6:1"
    if (hasContext(result, ratio)) continue;

    // Intentar inferir X e Y desde headline o transcripción
    const contextSource = (headline + ' ' + (transcriptionContext ?? '')).toLowerCase();

    let xLabel = 'unidades del primer elemento';
    let yLabel = 'unidades del segundo elemento';

    // Heurísticas simples basadas en palabras clave del contexto
    if (contextSource.includes('vaca') || contextSource.includes('toro')) {
      xLabel = 'vacas';
      yLabel = 'toro';
    } else if (contextSource.includes('alimento') || contextSource.includes('suplemento')) {
      xLabel = 'partes de alimento base';
      yLabel = 'parte de suplemento';
    } else if (contextSource.includes('agua') || contextSource.includes('mineral')) {
      xLabel = 'partes de agua';
      yLabel = 'parte de mineral';
    }

    const explanation = `, esto significa que se necesitan ${match[1]} ${xLabel} por cada ${match[2]} ${yLabel}`;
    result = result.replace(ratio, ratio + explanation);
  }

  return result;
}

// ---------------------------------------------------------------------------
// Transformación 2: porcentajes aislados
// ---------------------------------------------------------------------------

const PERCENT_REGEX = /\b(\d+(?:\.\d+)?)%/g;

function enhancePercentages(text: string): string {
  let result = text;

  const matches = [...text.matchAll(PERCENT_REGEX)];
  for (const match of matches) {
    const pct = match[0]; // e.g. "79%"
    if (hasContext(result, pct)) continue;

    const explanation = `, lo que indica que este valor representa ${match[1]} de cada 100 casos`;
    result = result.replace(pct, pct + explanation);
  }

  return result;
}

// ---------------------------------------------------------------------------
// Transformación 3: siglas técnicas sin explicación
// ---------------------------------------------------------------------------

function enhanceSiglas(text: string): string {
  let result = text;

  for (const [sigla, definition] of Object.entries(SIGLAS_GANADERAS)) {
    // Buscar la sigla como palabra completa (no como parte de otra palabra)
    const siglaRegex = new RegExp(`\\b${sigla}\\b`, 'g');
    const occurrences = [...result.matchAll(siglaRegex)];

    for (const match of occurrences) {
      const siglaFound = match[0];
      // Verificar si ya tiene explicación entre paréntesis justo después
      const afterIdx = (match.index ?? 0) + siglaFound.length;
      const after50 = result.slice(afterIdx, afterIdx + 60);

      const alreadyExplained =
        after50.startsWith(` (${definition}`) ||
        after50.startsWith(`(${definition}`) ||
        hasContext(result, siglaFound);

      if (!alreadyExplained) {
        // Reemplazar solo la primera ocurrencia sin explicación
        result = result.replace(siglaFound, `${siglaFound} (${definition})`);
        break; // Solo la primera aparición necesita la explicación
      }
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Transformación 4: hooks educativos
// ---------------------------------------------------------------------------

const HOOK_PHRASES: Record<string, string> = {
  percentage: 'Este porcentaje indica que ',
  ratio: 'Esta relacion significa que ',
  sigla: 'Este valor permite ',
  default: 'En la practica, esto significa que ',
};

/**
 * Detecta si el texto empieza directamente con un dato sin contexto introductorio
 * y prepend una frase educativa adecuada.
 */
function addEducationalHook(text: string): string {
  const trimmed = text.trimStart();

  // Ya tiene una frase introductoria si empieza con minúscula o con palabras de contexto
  const introWords = [
    'esto',
    'en la',
    'este',
    'esta',
    'el ',
    'la ',
    'los ',
    'las ',
    'cuando',
    'para ',
    'durante',
    'se ',
    'una ',
    'un ',
  ];
  const startsWithIntro = introWords.some((w) => trimmed.toLowerCase().startsWith(w));
  if (startsWithIntro) return text;

  // Detectar tipo de dato inicial
  if (/^\d+(?:\.\d+)?%/.test(trimmed)) {
    return HOOK_PHRASES.percentage + text;
  }
  if (/^\d+:\d+/.test(trimmed)) {
    return HOOK_PHRASES.ratio + text;
  }

  // Detectar si empieza con una sigla conocida
  const startsWithSigla = Object.keys(SIGLAS_GANADERAS).some((s) =>
    new RegExp(`^${s}\\b`).test(trimmed)
  );
  if (startsWithSigla) {
    return HOOK_PHRASES.sigla + text;
  }

  // Si empieza con un número (dato técnico genérico)
  if (/^\d/.test(trimmed)) {
    return HOOK_PHRASES.default + text;
  }

  return text;
}

// ---------------------------------------------------------------------------
// Función principal exportada
// ---------------------------------------------------------------------------

/**
 * Itera sobre cada slide y aplica transformaciones educativas al `body_text`.
 *
 * Reglas:
 * - NO modifica `headline`
 * - NO modifica `subdialogs`
 * - NO modifica `visual_suggestion` ni `design_notes`
 * - Solo agrega contexto, nunca elimina contenido existente
 */
export function enhanceSlideContent(slides: Slide[], transcriptionContext?: string): Slide[] {
  return slides.map((slide) => {
    let bodyText = slide.body_text;

    // 1. Detectar y enriquecer proporciones X:Y
    bodyText = enhanceRatios(bodyText, slide.headline, transcriptionContext);

    // 2. Detectar y enriquecer porcentajes aislados
    bodyText = enhancePercentages(bodyText);

    // 3. Detectar siglas técnicas sin explicación
    bodyText = enhanceSiglas(bodyText);

    // 4. Agregar hook educativo si el body empieza con un dato sin contexto
    bodyText = addEducationalHook(bodyText);

    return {
      ...slide,
      body_text: bodyText,
    };
  });
}
