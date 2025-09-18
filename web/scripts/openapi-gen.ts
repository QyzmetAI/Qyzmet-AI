import path from "node:path";
import { fileURLToPath } from "node:url";

import { generate } from "openapi-typescript-codegen";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OPENAPI_URL = process.env.OPENAPI_URL ?? "http://localhost:3000/docs/json";
const OUTPUT_DIR = process.env.OPENAPI_OUTPUT_DIR
  ? path.resolve(process.cwd(), process.env.OPENAPI_OUTPUT_DIR)
  : path.resolve(__dirname, "../lib/generated");

async function main() {
  console.log(`Генерация OpenAPI клиента из ${OPENAPI_URL} в ${OUTPUT_DIR}`);

  await generate({
    input: OPENAPI_URL,
    output: OUTPUT_DIR,
    httpClient: "axios",
    useOptions: true,
    useUnionTypes: true,
    exportCore: true,
    exportServices: true,
    exportSchemas: true,
    clientName: "QyzmetApiClient",
  });
}

main().catch((error) => {
  console.error("Не удалось сгенерировать OpenAPI клиент", error);
  process.exit(1);
});
