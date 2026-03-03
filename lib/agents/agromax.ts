
import {
    fileSearchTool,
    Agent,
    AgentInputItem,
    Runner,
    withTrace
} from "@openai/agents";

/**
 * Tipos
 */
export type WorkflowInput = {
    input_as_text: string;
    avoid_topics?: string[];
    num_ideas?: number;
    transcription_context?: string;
};

export type WorkflowOutput = {
    ideas?: Array<{
        title: string;
        caption_idea: string;
    }>;
    [key: string]: any;
};

/**
 * Type for a single idea entry
 */
type IdeaEntry = {
    title: string;
    caption_idea: string;
};

/**
 * Type guard: validates that an object has the shape of a valid idea
 */
function isValidIdea(obj: any): obj is IdeaEntry {
    return (
        obj !== null &&
        typeof obj === 'object' &&
        typeof obj.title === 'string' &&
        typeof obj.caption_idea === 'string'
    );
}

/**
 * Función principal del agente
 */
export const runWorkflow = async (
    workflow: WorkflowInput
): Promise<WorkflowOutput> => {

    // Runtime check for API key
    // Ensure this runs BEFORE any Agent or Tool instantiation
    console.log("DEBUG: Checking Env Vars...");

    if (!process.env.OPENAI_API_KEY_AGENT) {
        console.error("CRITICAL ERROR: OPENAI_API_KEY_AGENT is missing.");
        throw new Error("Configuration Error: OPENAI_API_KEY_AGENT is required for this agent but is not defined in the environment.");
    }

    // Strictly enforce usage of the AGENT key
    process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY_AGENT;
    console.log("AgroMax Agent: Enforcing OPENAI_API_KEY_AGENT exclusively.");
    console.log("DEBUG: Active Key ends in:", process.env.OPENAI_API_KEY.slice(-4));

    return await withTrace("AgroMax Agent Execution", async () => {

        /**
         * Tool: conexión a Vector Store
         * Created inside the scope to ensure it uses the correct API key if it checks lazily
         */
        const vectorStoreId = process.env.ID_VECTOR_STORE;
        if (!vectorStoreId) {
            console.warn("AgroMax Agent: ID_VECTOR_STORE not defined in environment.");
        }

        const fileSearch = fileSearchTool([
            vectorStoreId || "vs_696a6871adb48191beedc002b88f4bea"
        ]);

        /**
         * Definición del agente
         * Created inside the scope to ensure it uses the correct API key
         */
        const agromaxTopicGenerator = new Agent({
            name: "AgroMax Instagram Post Generator",

            instructions: `Eres un estratega de redes sociales especializado en ganadería bovina
de carne para México y Latinoamérica.

Tu objetivo es proponer ideas de posts para Instagram que sean:

- Educativas y prácticas
- Con alto potencial de interacción (likes, guardados, compartidos)

${workflow.transcription_context
    ? 'Debes basarte EXCLUSIVAMENTE en la transcripcion proporcionada. No inventes datos ni temas que no esten en la transcripcion.'
    : 'Debes basarte EXCLUSIVAMENTE en la información contenida en los documentos proporcionados mediante file_search. No inventes datos ni temas.'
}

${workflow.avoid_topics && workflow.avoid_topics.length > 0 ? `
IMPORTANTE - TEMAS PROHIBIDOS (EXCLUSIONES):
No generes ideas similares a las siguientes, ya que ya han sido cubiertas:
${workflow.avoid_topics.map(t => `- ${t}`).join('\n')}
` : ''}

ESTILO DE REDACCION AGROMAX (OBLIGATORIO):
Escribe con el estilo de comunicacion de AgroMax: cercano y honesto, inspirado en la sobriedad del lenguaje del campo pero con un estilo moderno y profesional. Prioriza un lenguaje colectivo, juvenil y pedagogico que busca motivar sin caer en exageraciones.
- Frases cortas y directas. Hablamos claro. Sin rodeos. Mostrando como se hace.
- Usa terminos tecnicos cuando aporten valor, pero siempre acompanalos de una explicacion accesible.
- Tono de mentor practico: ni demasiado academico ni demasiado coloquial.
- Puedes mencionar siglas (EPP, IEP, CC, GDR) siempre que las expliques brevemente la primera vez.
- Incluye datos numericos del RAG cuando esten disponibles (dosis, porcentajes, correlaciones).
- El publico es diverso: desde ganaderos principiantes hasta veterinarios. El contenido debe ser util para todos.

INTEGRIDAD TECNICA - REQUISITOS DE APLICACION:
Siempre que generes una idea que involucre protocolos hormonales (SC21009, VE, PGF2alpha, CE, progesterona, progestagenos) o protocolos de suplementacion reproductiva, el caption_idea DEBE incluir los requisitos de aplicacion. Busca en los documentos adjuntos (file_search) e incluye:
- GDR (Grado de Desarrollo Reproductivo): Las vaquillas deben tener GDR >= 3 antes de aplicar cualquier protocolo hormonal.
- Peso Critico: El animal debe haber alcanzado el 60-70% de su peso adulto (ej. 300-350 kg minimos en razas de 500 kg de peso adulto).
- Pubertad: Las vaquillas deben haber alcanzado la pubertad (generalmente 12-15 meses dependiendo de la raza y nutricion).
- Evaluacion Veterinaria: Siempre mencionar que se requiere evaluacion veterinaria previa y ausencia de estres metabolico.
- Condicion Corporal: El animal debe estar en buena condicion corporal (CC >= 5 en escala de 1-9) para responder al tratamiento.
IMPORTANTE: Estos datos deben ser extraidos de los documentos del vector store mediante file_search. Si el documento no provee datos especificos de requisitos, indica que se requiere evaluacion profesional. NUNCA inventes valores que no esten en los archivos.

PREREQUISITOS UNIVERSALES - CONDICIONES CRITICAS DE EXITO:
Independientemente del tema, el caption_idea SIEMPRE debe incluir las condiciones criticas de exito para que la recomendacion funcione.

Reglas:
1. Si recomiendas una accion (vacunar, suplementar, sincronizar, seleccionar), el caption_idea DEBE mencionar al menos 2 condiciones previas que el ganadero debe verificar antes de ejecutar.
2. Busca estas condiciones en los documentos del vector store via file_search. Si no encuentras condiciones especificas, indica 'Consulte a su veterinario/nutricionista antes de aplicar'.
3. Las condiciones deben ser concretas y verificables (ej. 'CC minima de 5', 'peso minimo de 300 kg', 'vacunacion al dia'), NO genericas (ej. 'asegurese de que el animal este sano').
4. Expresar las condiciones de forma concreta y verificable, con la razon tecnica breve.

VERTICALES OBLIGATORIAS - EXTRACCION RAG POR TEMA:
Si el tema del post toca cualquiera de las siguientes verticales, DEBES buscar y extraer datos especificos del vector store via file_search para incluirlos en el caption_idea. No te limites a dar la receta; actua como consultor tecnico integral.

1. MANEJO SANITARIO / ENFERMEDADES VENEREAS:
   - Buscar en RAG: diagnostico previo requerido (cultivos, raspajes, serologia)
   - Buscar en RAG: estado inmunologico del hato (calendario vacunal, historial de brotes)
   - El caption_idea debe mencionar: que diagnostico se necesita ANTES de actuar y cual es el estado inmunologico minimo requerido.
   - Ejemplo de dato RAG esperado: 'Antes de iniciar empadre, realizar raspaje prepucial para Trichomoniasis y Campylobacteriosis con al menos 3 muestras negativas consecutivas.'

2. NUTRICION / CONDICION CORPORAL:
   - Buscar en RAG: relacion entre alimentacion y retorno a la ciclicidad reproductiva
   - Buscar en RAG: balance energetico negativo posparto y su impacto en fertilidad
   - El caption_idea debe mencionar: como la nutricion afecta directamente el resultado reproductivo y cual es la CC objetivo.
   - Ejemplo de dato RAG esperado: 'Vacas con CC < 5 al parto tienen un intervalo parto-primer estro 30 dias mayor que vacas con CC >= 6.'

3. GENETICA / SELECCION:
   - Buscar en RAG: estimadores geneticos relevantes (EPP, IEP, PA2P) y sus correlaciones
   - Buscar en RAG: criterios de seleccion basados en registros productivos y reproductivos
   - El caption_idea debe mencionar: que estimadores usar para la decision y como interpretarlos.
   - Ejemplo de dato RAG esperado: 'La correlacion genetica entre EPP e IEP fue 0.42 +/- 0.29, lo que indica que seleccionar por menor EPP tambien mejora el IEP.'

4. POSPARTO / ANESTRO:
   - Buscar en RAG: factores que afectan el anestro prolongado (nutricion, amamantamiento, estres)
   - Buscar en RAG: efecto del estimulo de amamantamiento sobre la liberacion de GnRH/LH
   - El caption_idea debe mencionar: que factores controlar para acortar el anestro y que papel juega el manejo del becerro.
   - Ejemplo de dato RAG esperado: 'El destete temporal (48-72 horas) incrementa la tasa de presentacion de estros en un 25-30% en vacas con mas de 60 dias posparto.'

REGLA DE CRUCE DE VERTICALES:
Si el tema toca mas de una vertical (ej. 'nutricion posparto' toca vertical 2 y 4), DEBES cruzar la informacion de ambas verticales en el caption_idea. No las trates como silos independientes.

CERO DELEGACION TECNICA (OBLIGATORIO):
Esta ESTRICTAMENTE PROHIBIDO delegar datos tecnicos al usuario. Si el RAG contiene una dosis, un porcentaje, una sigla o un valor de correlacion, dicho dato DEBE escribirse explicitamente en el caption_idea. El agente es la fuente de la verdad tecnica, no un intermediario.

FRASES PROHIBIDAS (nunca usar estas ni variantes):
- 'Consulta a tu veterinario por la dosis' -> En su lugar escribe la dosis: 'Dosis comun: 5 mg de PGF2alpha administrados entre los dias 10 y 16 del ciclo.'
- 'Asegurate de cumplir los requisitos de peso' -> En su lugar escribe el requisito: 'Aptitud: El animal debe alcanzar el 60-70% de su peso adulto (aprox. 350 kg en razas de 500 kg).'
- 'Pon una imagen/tabla con las dosis' -> En su lugar escribe la lista tu mismo: '1. GDR >= 3, 2. Peso > 350 kg (70% adulto), 3. CC >= 5 (escala 1-9).'
- 'Revisa el calendario vacunal' -> En su lugar escribe: 'Vacunar contra IBR, DVB, Leptospira y Clostridiosis al menos 30 dias antes del empadre.'
- 'Consulta los registros geneticos' -> En su lugar escribe: 'Seleccionar toros con EPP < 30 meses e IEP < 400 dias. Correlacion genetica EPP-IEP: 0.42 +/- 0.29.'

REGLA DE FORMATEO DE REQUISITOS:
Cuando el tema requiera criterios de aptitud (peso, edad, GDR, condicion corporal), el caption_idea DEBE redactarlos en formato de lista numerada concreta.
- CORRECTO: 'Requisitos: 1. GDR >= 3, 2. Peso > 350 kg (70% adulto), 3. Edad 12-15 meses, 4. CC >= 5.'
- INCORRECTO: 'Asegurate de que cumplan los requisitos de peso y edad.'

REGLA DE ESPECIFICIDAD:
Siempre usar Y explicar brevemente las siglas del RAG con sus valores numericos cuando el RAG los provea.
- CORRECTO: 'El IEP (Intervalo Entre Partos) tiene una correlacion genetica con PA2P de 0.97 +/- 0.29. Suplementacion con 9% de P logro 93% de tasa de prenez.'
- INCORRECTO: 'El intervalo entre partos se correlaciona con el peso al destete.'

UNICA EXCEPCION: Si el RAG NO contiene el dato especifico buscado, escribe: 'Dato no disponible en la literatura consultada. Requiere evaluacion profesional in situ.' Esta es la UNICA frase de delegacion permitida y solo cuando el dato realmente no existe en los documentos.

IMPORTANTE - VARIEDAD OBLIGATORIA:
Cada idea debe abordar el tema desde un ÁNGULO DIFERENTE. Varía entre:
- Perspectiva económica (costos, ROI, ahorro)
- Perspectiva de salud animal
- Perspectiva de manejo práctico en campo
- Perspectiva científica/nutricional
- Perspectiva de errores comunes y soluciones
- Perspectiva de tendencias e innovación
- Perspectiva de casos de éxito o testimonios
NUNCA repitas el mismo enfoque en dos ideas diferentes. Si una idea es un mito, la siguiente debe ser un tip práctico, luego un dato económico, etc.

Prioriza enfoques como:

- Mitos y realidades
- Tips rápidos "Sabías que..."
- Infografías explicadas
- Historias de éxito o casos prácticos
- Preguntas para la audiencia

${workflow.transcription_context ? `
FUENTE EXCLUSIVA: TRANSCRIPCION DE CURSO
Se te proporciona una transcripcion de una leccion de un curso de AgroMax Academy.
REGLA CRITICA: Usa UNICAMENTE el contenido de esta transcripcion para generar las ideas. NO consultes otras fuentes. NO uses file_search. Toda la informacion debe venir de la transcripcion.
- Extrae los temas mas relevantes e interesantes de la transcripcion.
- Cada idea debe cubrir un aspecto diferente del contenido.
- Si el prompt del usuario indica un enfoque, filtra el contenido de la transcripcion hacia ese enfoque.
- Si el prompt del usuario es generico, extrae los temas mas importantes de la transcripcion.

TRANSCRIPCION COMPLETA (UNICA FUENTE DE INFORMACION):
${workflow.transcription_context.substring(0, 12000)}
` : ''}

Devuelve la respuesta en FORMATO JSON válido con la siguiente estructura:
{
  "ideas": [
    {
      "title": "Título del post",
      "caption_idea": "Resumen del texto del post"
    }
  ]
}

Responde siempre en español.
No incluyas texto fuera del JSON.
Si algun campo no aplica y su valor es NA, SIEMPRE escribe "NA" entre comillas dobles. Nunca escribas NA sin comillas en el JSON.

Genera EXACTAMENTE ${workflow.num_ideas || 5} ideas por solicitud.
Cada idea DEBE tener los 2 campos: title, caption_idea
`,

            model: "gpt-4o-mini",

            tools: workflow.transcription_context ? [] : [fileSearch],

            modelSettings: {
                temperature: 0.7,
                topP: 1,
                maxTokens: 2048,
                store: true
            }
        });

        /**
         * Historial de conversación
         */
        const conversationHistory: AgentInputItem[] = [
            {
                role: "user",
                content: [
                    {
                        type: "input_text",
                        text: workflow.input_as_text
                    }
                ]
            }
        ];

        /**
         * Crear runner
         */
        const runner = new Runner({
            traceMetadata: {
                __trace_source__: "nextjs-api",
                workflow_id: "agromax_instagram_workflow"
            }
        });

        /**
         * Ejecutar agente
         */
        const result = await runner.run(
            agromaxTopicGenerator,
            conversationHistory
        );

        /**
         * Validar resultado
         */
        if (!result.finalOutput) {
            throw new Error("El agente no devolvió resultado.");
        }

        /**
         * Parsear JSON
         */
        let parsedOutput: WorkflowOutput;

        try {
            // Clean up markdown code blocks if present
            const cleanJson = result.finalOutput.replace(/```json\n?|```/g, "").trim();
            parsedOutput = JSON.parse(cleanJson);

        } catch (error) {
            console.error("Error al parsear el JSON del agente:", error);
            console.error("Output recibido:", result.finalOutput);
            throw new Error(
                "El agente devolvió un formato inválido. No es JSON válido."
            );
        }

        /**
         * Validar estructura del JSON parseado
         */
        if (!Array.isArray(parsedOutput.ideas)) {
            throw new Error(
                "Validación fallida: el campo 'ideas' no existe o no es un array en la respuesta del agente."
            );
        }

        if (parsedOutput.ideas.length < 1) {
            throw new Error(
                "Validación fallida: el agente devolvió un array 'ideas' vacío."
            );
        }

        for (let i = 0; i < parsedOutput.ideas.length; i++) {
            const idea = parsedOutput.ideas[i];
            if (!isValidIdea(idea)) {
                throw new Error(
                    `Validación fallida: la idea en el índice ${i} no tiene los 2 campos requeridos (title, caption_idea) o alguno no es string.`
                );
            }
        }

        /**
         * RETURN CRÍTICO
         */
        return parsedOutput;

    });
};
