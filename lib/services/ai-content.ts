import { OpenAI } from "openai";

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

/** "live" = transmisión en vivo (presentadores + chat). "course" = lección/curso (video instructivo). */
export type ContentKind = "live" | "course";

export async function generateAIContent(
    transcription: string,
    field: "title" | "description" | "resumen" | "questions_answers",
    currentContent: string = "",
    contentKind: ContentKind = "course"
): Promise<string> {
    if (!process.env.OPENAI_API_KEY) {
        throw new Error("Missing OpenAI API Key");
    }

    const baseSystem =
        "Eres un experto en educación sobre agronegocios, ganadería y agricultura. Tu objetivo es generar contenido didáctico, claro y específico para una academia online. Evita lenguaje de marketing o clickbait, enfócate en el valor educativo y técnico.";

    const liveContext =
        " El contenido es una transmisión en vivo (live). Hay al menos una persona hablando (a menudo dos o más). Suele haber un chat donde varias personas interactúan con comentarios y preguntas; la transcripción puede incluir tanto lo que dicen los presentadores como referencias o lectura de mensajes del chat.";

    const courseContext =
        " El contenido es un video de lección o curso: material instructivo (clase, tutorial, etc.), sin chat ni interacción en vivo.";

    let systemPrompt = baseSystem + (contentKind === "live" ? liveContext : courseContext);
    let userPrompt = "";

    let contextAddition = "";
    if (currentContent) {
        contextAddition = `\n\nContenido actual (para referencia): "${currentContent.substring(0, 1000)}"`;
    }
    const contentContext = transcription.substring(0, 100000); // Increased from 15000 to 100000 to cover full hour+ videos
    const transcriptLabel = contentKind === "live" ? "Transcripción del live:" : "Transcripción del video:";

    if (contentKind === "live") {
        switch (field) {
            case "title":
                systemPrompt += " Genera un título claro y específico para una plataforma de enseñanza (academia). El tema debe centrarse en comunidades de agricultura, agronegocios o ganadería. Máximo 60 caracteres.";
                userPrompt = `Genera 1 opción de título para este video (live). Debe ser educativo, directo y atractivo para estudiantes del sector agropecuario.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
            case "description":
                systemPrompt += " Genera una descripción breve que funcione como una 'preview' de lo que trata el video. Debe invitar a ver el contenido explicando el valor principal, sin ser exagerada. Máximo 3 oraciones.";
                userPrompt = `Genera una descripción corta (tipo preview) para este video (live). Resume el tema principal y el valor que obtendrá el estudiante.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
            case "resumen":
                systemPrompt += " Genera un resumen completo detallado en formato Markdown. Estructura implícita requerida:\n\n### Introducción\nBienvenida al usuario, presentación del tema y objetivos del video.\n\n### Contenido\nToda la información relevante y educativa, información técnica, educativa y relevante.\n\n### Conclusiones\nConclusiones dadas en el video. Si no hay explícitas, genera una conclusión bien sustentada basada en la información, no inicies con la frase 'En conclusión'.\n\nIMPORTANTE: No uses bloques de código (```markdown), ni pongas los títulos (introducción, contenido, conclusiones). Devuelve el texto en markdown puro.";
                userPrompt = `Crea un resumen educativo detallado del video en Markdown siguiendo estrictamente la estructura implícita: Introducción, Contenido importante hecho con la finalidad de poder aprender sin ver el video, y Conclusiones. Pon el puro contenido sin títulos: Introducción, Contenido, Conclusiones. El objetivo es que el usuario aprenda sin ver el video.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
            case "questions_answers":
                systemPrompt += " Eres un asistente exhaustivo. Tu tarea es extraer ABSOLUTAMENTE TODAS las preguntas formuladas por la audiencia o el moderador y sus respectivas respuestas dadas por el experto. IMPORTANTE: Devuelve ÚNICAMENTE las preguntas y respuestas. No incluyas saludos, introducciones como 'Aquí tienes las preguntas...', ni conclusiones. Solo el contenido.";
                userPrompt = `Analiza toda la transcripción y extrae TODAS las interacciones de Pregunta-Respuesta. Formato:\n**P: Pregunta exacta**\nR: Respuesta completa\n\nSi no hay respuesta a una pregunta, omítela. Asegúrate de cubrir el video de principio a fin. NO agregues texto extra al principio ni al final.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
        }
    } else {
        // course: lección / video instructivo
        switch (field) {
            case "title":
                systemPrompt += " Genera un título claro y específico para una plataforma de enseñanza (academia). El tema debe centrarse en agricultura, agronegocios o ganadería. Máximo 60 caracteres.";
                userPrompt = `Genera 1 opción de título para esta lección. Debe ser educativo, profesional y claro para el estudiante.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
            case "description":
                systemPrompt += " Genera una descripción breve que funcione como una 'preview' de lo que trata la lección. Texto plano. Máximo 3 oraciones.";
                userPrompt = `Genera una descripción corta (tipo preview) para esta lección. Resume qué aprenderá el estudiante.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
            case "resumen":
                systemPrompt += " Genera un resumen completo detallado en formato Markdown. Estructura implícita requerida:\n\n### Introducción\nBienvenida, tema y objetivos.\n\n### Contenido\nInformación detallada técnica, educativa y relevante. Usa listas y negritas.\n\n### Conclusiones\nConclusiones principales o cierre del tema. Si no hay explícitas, genera una sustentada en el contenido, para esta sección, no inicies con la frase 'En conclusión'.\n\nIMPORTANTE: No uses bloques de código (```markdown) ni pongas los títulos (introducción, contenido, conclusiones). Devuelve el texto en markdown puro.";
                userPrompt = `Crea un resumen educativo detallado de la lección en Markdown siguiendo la estructura implicita: Introducción, Contenido, y Conclusiones. Pon el puro contenido sin títulos: Introducción, Contenido, Conclusiones. El usuario debe poder obtener toda la información detallada sin ver el video.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
            case "questions_answers":
                systemPrompt += " Eres un asistente exhaustivo. Tu tarea es extraer ABSOLUTAMENTE TODAS las preguntas formuladas y sus respectivas respuestas. IMPORTANTE: Devuelve ÚNICAMENTE las preguntas y respuestas. No incluyas saludos, introducciones ni conclusiones. Solo el contenido.";
                userPrompt = `Analiza toda la transcripción y extrae TODAS las interacciones de Pregunta-Respuesta. Formato:\n**P: [Pregunta]**\nR: [Respuesta]\n\nNO agregues texto extra al principio ni al final.\n\n${transcriptLabel}\n"${contentContext}"${contextAddition}`;
                break;
        }
    }

    const completion = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
    });

    let content = completion.choices[0].message.content?.trim() || "";

    // Remove markdown code blocks if present
    content = content.replace(/^```markdown\s*/, '').replace(/^```\s*/, '').replace(/\s*```$/, '');

    return content.replace(/^"|"$/g, '').trim();
}
