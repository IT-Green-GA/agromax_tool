// Configurable prompt templates for generating technical sheets (fichas tecnicas)
// Edit this file to change format, header, sections, tone, etc.

export type TechnicalSheetParams = {
  moduleTitle: string;
  courseTitle: string;
  transcriptions: string;
};

export type IncrementalParams = {
  moduleTitle: string;
  courseTitle: string;
  existingSheet: string;
  newLessonsTranscriptions: string;
};

export type CourseTechnicalSheetParams = {
  courseTitle: string;
  modules: Array<{ title: string; order: number }>;
  transcriptions: string;
};

export type CourseIncrementalParams = {
  courseTitle: string;
  existingSheet: string;
  newTranscriptions: string;
  moduleContext: string;
};

export const TECHNICAL_SHEET_PROMPTS = {
  systemPrompt:
    "Eres un experto en educacion agropecuaria de AgroMax Academy. Generas fichas tecnicas profesionales de modulos de cursos. Responde SIEMPRE en Markdown puro sin bloques de codigo. Sigue la estructura que se te indica al pie de la letra.",

  generateFull: (params: TechnicalSheetParams): string => {
    const { moduleTitle, courseTitle, transcriptions } = params;

    const header =
      "# FICHA TECNICA\n" +
      "**Curso:** " + courseTitle + "\n" +
      "**Modulo:** " + moduleTitle + "\n" +
      "**Generado por:** AgroMax Academy AI";

    return (
      header +
      "\n\n" +
      "Genera la ficha tecnica del modulo \"" + moduleTitle + "\" del curso \"" + courseTitle + "\" con la siguiente estructura EXACTA:\n\n" +
      "## Resumen Ejecutivo\n" +
      "Un parrafo que resuma de que trata el modulo completo y que aprendera el estudiante.\n\n" +
      "## Objetivos de Aprendizaje\n" +
      "Lista numerada de 3 a 5 objetivos concretos que el estudiante lograra al completar el modulo.\n\n" +
      "## Temas por Leccion\n" +
      "Para cada leccion, un bullet con el titulo y un resumen de 1-2 oraciones de lo que cubre.\n\n" +
      "## Conceptos Clave\n" +
      "Lista de los conceptos tecnicos mas importantes mencionados en el modulo (maximo 15).\n\n" +
      "## Aplicacion Practica\n" +
      "Como puede el estudiante aplicar lo aprendido en su operacion ganadera/agricola.\n\n" +
      "Transcripciones del modulo:\n" +
      transcriptions
    );
  },

  generateIncremental: (params: IncrementalParams): string => {
    const { moduleTitle, courseTitle, existingSheet, newLessonsTranscriptions } = params;

    return (
      "Ficha tecnica existente del modulo \"" + moduleTitle + "\" del curso \"" + courseTitle + "\":\n\n" +
      existingSheet +
      "\n\n---\n\n" +
      "Transcripciones de las NUEVAS lecciones agregadas al modulo:\n\n" +
      newLessonsTranscriptions +
      "\n\n---\n\n" +
      "Actualiza la ficha tecnica existente agregando la informacion de las nuevas lecciones. " +
      "NO modifiques ni elimines nada de lo que ya esta. " +
      "Solo agrega: un nuevo bullet en Temas por Leccion, nuevos conceptos clave si aplica, " +
      "y actualiza el Resumen Ejecutivo si es necesario para reflejar el contenido nuevo. " +
      "Manten el mismo formato y estilo."
    );
  },

  generateCourseFull: (params: CourseTechnicalSheetParams): { system: string; user: string } => {
    const { courseTitle, modules, transcriptions } = params;

    const moduleList = modules
      .sort((a, b) => a.order - b.order)
      .map((m, i) => `${i + 1}. ${m.title}`)
      .join("\n");

    const header =
      "# FICHA TECNICA DEL CURSO\n" +
      "**Curso:** " + courseTitle + "\n" +
      "**Generado por:** AgroMax Academy AI\n\n" +
      "**Modulos del curso:**\n" + moduleList;

    const user =
      header +
      "\n\n" +
      "Genera la ficha tecnica del curso \"" + courseTitle + "\" con la siguiente estructura EXACTA:\n\n" +
      "## Resumen Ejecutivo del Curso\n" +
      "Un parrafo que resuma de que trata el curso completo y que aprendera el estudiante al completarlo.\n\n" +
      "## Objetivos de Aprendizaje\n" +
      "Lista numerada de 5 a 8 objetivos concretos que el estudiante lograra al completar el curso.\n\n" +
      "## Estructura del Curso (lista de modulos con descripcion breve)\n" +
      "Para cada modulo, un bullet con el titulo y una descripcion breve de lo que cubre.\n\n" +
      "## Temas por Modulo y Leccion (agrupado: Modulo > Lecciones)\n" +
      "Para cada modulo, listar sus lecciones con un resumen de 1-2 oraciones de lo que cubre cada una.\n\n" +
      "## Conceptos Clave\n" +
      "Lista de los conceptos tecnicos mas importantes mencionados en el curso (maximo 20).\n\n" +
      "## Aplicacion Practica\n" +
      "Como puede el estudiante aplicar lo aprendido en su operacion ganadera/agricola.\n\n" +
      "Transcripciones del curso (agrupadas por modulo):\n" +
      transcriptions.substring(0, 150000);

    return {
      system: TECHNICAL_SHEET_PROMPTS.systemPrompt,
      user,
    };
  },

  generateCourseIncremental: (params: CourseIncrementalParams): { system: string; user: string } => {
    const { courseTitle, existingSheet, newTranscriptions, moduleContext } = params;

    const user =
      "Ficha tecnica existente del curso \"" + courseTitle + "\":\n\n" +
      existingSheet +
      "\n\n---\n\n" +
      "Modulos nuevos agregados al curso:\n" + moduleContext +
      "\n\n---\n\n" +
      "Transcripciones de los NUEVOS modulos y lecciones:\n\n" +
      newTranscriptions +
      "\n\n---\n\n" +
      "Actualiza la ficha tecnica existente del curso agregando la informacion de los nuevos modulos. " +
      "NO modifiques ni elimines nada de lo que ya esta. " +
      "Solo agrega: nuevos modulos a la seccion Estructura del Curso, " +
      "nuevas lecciones a la seccion Temas por Modulo y Leccion, " +
      "nuevos conceptos clave si aplica, " +
      "y actualiza el Resumen Ejecutivo para reflejar el contenido nuevo. " +
      "Manten el mismo formato y estilo.";

    return {
      system: TECHNICAL_SHEET_PROMPTS.systemPrompt,
      user,
    };
  },
};
