"""Контрактные тесты модели: соответствие схемы и валидные примеры."""
from __future__ import annotations

import unittest

from app import InferenceResponse, Citation
from schema import RESPONSE_JSON_SCHEMA


class TestModelContract(unittest.TestCase):
    def test_schema_has_required_fields(self) -> None:
        # Проверяем ключевые поля контракта
        props = set(RESPONSE_JSON_SCHEMA.get("properties", {}).keys())
        self.assertIn("answer_markdown", props)
        self.assertIn("citations", props)

        # additionalProperties запрещены на верхнем уровне контракта
        self.assertFalse(RESPONSE_JSON_SCHEMA.get("additionalProperties", True))

    def test_pydantic_accepts_valid_payload(self) -> None:
        # Валидный пример должен проходить валидацию pydantic
        payload = {
            "answer_markdown": "Тестовый ответ",
            "citations": [
                {
                    "doc_code": "KZ-001",
                    "doc_name": "Закон РК",
                    "pages": [1, 2],
                    "score": 0.95,
                }
            ],
        }
        model = InferenceResponse(**payload)
        self.assertEqual(model.answer_markdown, "Тестовый ответ")
        self.assertEqual(len(model.citations), 1)
        self.assertIsInstance(model.citations[0], Citation)

    def test_pydantic_rejects_invalid_payload(self) -> None:
        # Отсутствует обязательное поле answer_markdown
        with self.assertRaises(Exception):
            InferenceResponse(citations=[])


if __name__ == "__main__":
    unittest.main()

