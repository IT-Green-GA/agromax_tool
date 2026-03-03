
const { OpenAI } = require("openai");

// Load env vars if not already loaded (for local run)
// In a script like this, we might need dotenv if not running via next/runner
// But we can try to rely on the user having the env vars set or we can read .env.local manually
const fs = require('fs');
const path = require('path');

function loadEnv() {
    try {
        // Try multiple paths
        const paths = [
            path.resolve(__dirname, '../.env.local'),
            path.resolve(process.cwd(), '.env.local'),
            path.resolve(__dirname, '../.env'),
            path.resolve(process.cwd(), '.env')
        ];

        let found = false;

        for (const envPath of paths) {
            if (fs.existsSync(envPath)) {
                console.log(`Loading env from: ${envPath}`);
                const envConfig = fs.readFileSync(envPath, 'utf8');

                // Simple state machine to handle multi-line values
                let currentKey = null;
                let currentValue = "";
                let inQuote = false;
                let quoteChar = null;

                const lines = envConfig.split('\n');

                lines.forEach((line, index) => {
                    const trimmedLine = line.trim();

                    // If we are gathering a multi-line value
                    if (currentKey) {
                        currentValue += "\n" + line;
                        if (inQuote && line.trim().endsWith(quoteChar)) {
                            // End of quoted multi-line value? 
                            // This is a naive check. A robust one would check for unescaped quote.
                            // Assuming typical .env format where closing quote is at end of line.

                            // Clean up value
                            let cleanValue = currentValue.trim();
                            if ((cleanValue.startsWith('"') && cleanValue.endsWith('"')) ||
                                (cleanValue.startsWith("'") && cleanValue.endsWith("'"))) {
                                cleanValue = cleanValue.slice(1, -1);
                            }

                            process.env[currentKey] = cleanValue;
                            console.log(`Found multi-line key '${currentKey}'`);

                            // Reset
                            currentKey = null;
                            currentValue = "";
                            inQuote = false;
                            quoteChar = null;
                        }
                        return;
                    }

                    if (!trimmedLine || trimmedLine.startsWith('#')) return;

                    const match = line.match(/^\s*([^#=]+?)\s*=\s*(.*)?$/);
                    if (match) {
                        const key = match[1].trim();
                        let value = (match[2] || '').trim();

                        // Check for start of quoted multi-line
                        if ((value.startsWith('"') && !value.endsWith('"')) ||
                            (value.startsWith("'") && !value.endsWith("'"))) {
                            currentKey = key;
                            currentValue = value;
                            inQuote = true;
                            quoteChar = value.charAt(0);
                            return;
                        }

                        // Single line value
                        if ((value.startsWith('"') && value.endsWith('"')) ||
                            (value.startsWith("'") && value.endsWith("'"))) {
                            value = value.slice(1, -1);
                        }

                        console.log(`Found key '${key}'`);
                        if (!process.env[key]) {
                            process.env[key] = value;
                        }
                    }
                });
                found = true;
                break; // Stop after first successful load (priority to .env.local)
            }
        }

        if (!found) {
            console.error("Could not find .env.local or .env file in expected locations.");
            console.error("Searched in:", paths);
        }

    } catch (e) {
        console.error("Could not load env file", e);
    }
}

loadEnv();

async function listVectorStores() {
    const apiKey = process.env.OPENAI_API_KEY_BLOGS || process.env.OPENAI_API_KEY;

    if (!apiKey) {
        console.error("Error: No OPENAI_API_KEY or OPENAI_API_KEY_BLOGS found in environment.");
        return;
    }

    console.log(`Using API Key ending in: ...${apiKey.slice(-4)}`);

    const openai = new OpenAI({ apiKey });

    try {
        console.log("Listing Vector Stores...");
        const vectorStores = await openai.beta.vectorStores.list();

        if (vectorStores.data.length === 0) {
            console.log("No Vector Stores found for this API Key/Project.");
        } else {
            console.log("\nAvailable Vector Stores:");
            vectorStores.data.forEach(vs => {
                console.log(`- ID: ${vs.id}`);
                console.log(`  Name: ${vs.name}`);
                console.log(`  Status: ${vs.status}`);
                console.log(`  File Count: ${vs.file_counts.total}`);
                console.log("-----------------------------------");
            });
        }
    } catch (error) {
        console.error("Error listing vector stores:", error.message);
        if (error.status === 401) {
            console.error("Check if your API Key is correct.");
        }
    }
}

listVectorStores();
