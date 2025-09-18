import Ajv, { ErrorObject } from 'ajv';

import { LlmInferenceResponse } from '../llm.client';

const LLM_RESPONSE_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  required: ['answer_markdown', 'citations'],
  additionalProperties: false,
  properties: {
    answer_markdown: {
      type: 'string',
      minLength: 1,
      maxLength: 40000,
    },
    citations: {
      type: 'array',
      items: {
        type: 'object',
        required: ['doc_code', 'doc_name'],
        additionalProperties: false,
        properties: {
          doc_code: {
            type: 'string',
            maxLength: 128,
          },
          doc_name: {
            type: 'string',
            maxLength: 512,
          },
          effective_from: {
            type: 'string',
          },
          article_num: {
            type: 'string',
          },
          article_title: {
            type: 'string',
          },
          pages: {
            type: 'array',
            items: {
              type: 'integer',
              minimum: 0,
            },
            minItems: 0,
            maxItems: 2,
          },
          score: {
            type: 'number',
            minimum: 0,
          },
        },
      },
    },
  },
} as const;

const ajv = new Ajv({
  allErrors: true,
  strict: false,
  removeAdditional: false,
});

const validateResponse = ajv.compile<LlmInferenceResponse>(LLM_RESPONSE_SCHEMA);

export interface JsonSchemaValidationError {
  path: string;
  message: string;
}

export interface JsonSchemaValidationResult {
  ok: boolean;
  data?: LlmInferenceResponse;
  errors?: JsonSchemaValidationError[];
}

export function validateLlmResponseSchema(payload: unknown): JsonSchemaValidationResult {
  if (validateResponse(payload)) {
    return {
      ok: true,
      data: payload,
    };
  }

  return {
    ok: false,
    errors: (validateResponse.errors ?? []).map(normalizeError),
  };
}

function normalizeError(error: ErrorObject): JsonSchemaValidationError {
  const path = error.instancePath ? error.instancePath : error.schemaPath;
  const message = error.message ?? 'Ошибка валидации';

  return {
    path,
    message,
  };
}

export { LLM_RESPONSE_SCHEMA };
