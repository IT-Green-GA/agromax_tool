/**
 * Shared blog type definitions and constants.
 * This file is NOT "use server" so it can be imported by both
 * server actions and client components.
 */

export type BlogType =
  | "guia_practica"
  | "articulo_explicativo"
  | "comparativa"
  | "tips_consejos"
  | "errores_comunes"
  | "caso_practico"
  | "framework_metodo"
  | "checklist_practico"
  | "mitos_realidad"
  | "tendencias_innovacion";

export const blogTypeLabels: Record<BlogType, { label: string; emoji: string; description: string }> = {
  guia_practica: { label: "Guía práctica", emoji: "📋", description: "Te guiamos paso a paso para aplicar una técnica en tu operación" },
  articulo_explicativo: { label: "Artículo explicativo", emoji: "📖", description: "Te explicamos conceptos clave de forma clara y práctica" },
  comparativa: { label: "Comparativa", emoji: "⚖️", description: "Comparamos opciones para que tomes la mejor decisión" },
  tips_consejos: { label: "Tips y consejos prácticos", emoji: "💡", description: "Consejos prácticos que puedes aplicar desde hoy" },
  errores_comunes: { label: "Errores comunes", emoji: "⚠️", description: "Identificamos errores frecuentes y cómo corregirlos" },
  caso_practico: { label: "Caso real/caso práctico", emoji: "🏆", description: "Compartimos casos reales con resultados y aprendizajes" },
  framework_metodo: { label: "Framework técnico/Método", emoji: "🔧", description: "Te presentamos un método estructurado y replicable" },
  checklist_practico: { label: "Checklist práctico", emoji: "✅", description: "Lista de verificación para que revises en campo" },
  mitos_realidad: { label: "Mitos vs Realidad", emoji: "🔍", description: "Separamos los mitos de la realidad con evidencia" },
  tendencias_innovacion: { label: "Tendencias e Innovación", emoji: "🚀", description: "Exploramos juntos las tendencias que están transformando el sector" },
};

export const blogTypeStructures: Record<BlogType, { objective: string; sections: string[] }> = {
  guia_practica: {
    objective: "Enseñar cómo realizar una acción específica paso a paso",
    sections: ["Introducción (problema)", "Qué aprenderá el lector", "Paso 1", "Paso 2", "Paso 3", "Errores comunes", "Resumen práctico", "Conclusión"],
  },
  articulo_explicativo: {
    objective: "Explicar conceptos técnicos de forma clara, conceptual y educativa",
    sections: ["Introducción", "Definición del concepto", "Cómo funciona", "Ejemplo práctico", "Ventajas", "Limitaciones", "Conclusión"],
  },
  comparativa: {
    objective: "Ayudar al lector a decidir entre opciones",
    sections: ["Introducción", "Qué se compara", "Tabla comparativa", "Análisis criterio por criterio", "Cuándo elegir cada opción", "Conclusión"],
  },
  tips_consejos: {
    objective: "Ofrecer consejos accionables rápidos",
    sections: ["Introducción breve", "Tip 1", "Tip 2", "Tip 3", "Resumen final"],
  },
  errores_comunes: {
    objective: "Evitar malas prácticas en campo o formulación",
    sections: ["Introducción", "Error 1 — Por qué ocurre — Cómo evitarlo", "Error 2 — Por qué ocurre — Cómo evitarlo", "Error 3 — Por qué ocurre — Cómo evitarlo", "Resumen final"],
  },
  caso_practico: {
    objective: "Mostrar resultados reales y aprendizajes de un caso",
    sections: ["Contexto del rancho", "Problema inicial", "Intervención aplicada", "Resultados obtenidos", "Lecciones aprendidas", "Conclusión"],
  },
  framework_metodo: {
    objective: "Presentar una metodología estructurada",
    sections: ["Problema general", "Propuesta del método", "Componentes del framework", "Aplicación práctica", "Checklist final", "Conclusión"],
  },
  checklist_practico: {
    objective: "Permitir revisión rápida en campo",
    sections: ["Introducción", "Checklist por categorías", "Errores a revisar", "Recomendaciones finales"],
  },
  mitos_realidad: {
    objective: "Corregir creencias incorrectas con evidencia",
    sections: ["Introducción", "Mito 1 — Realidad científica — Explicación práctica", "Mito 2 — Realidad científica — Explicación práctica", "Mito 3 — Realidad científica — Explicación práctica", "Conclusión"],
  },
  tendencias_innovacion: {
    objective: "Mostrar nuevas tecnologías o enfoques emergentes",
    sections: ["Contexto actual", "Nueva tendencia", "Cómo funciona", "Aplicación práctica", "Impacto esperado", "Conclusión"],
  },
};
