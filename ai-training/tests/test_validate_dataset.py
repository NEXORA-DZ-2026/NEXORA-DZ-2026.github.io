import json
import tempfile
import unittest
from pathlib import Path

from validate_dataset import load_rows, validate


class DatasetIntegrityTests(unittest.TestCase):
    def write(self, directory, name, rows):
        path = Path(directory) / name
        path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                        encoding="utf-8")
        return str(path)

    def row(self, prompt, answer="Answer"):
        return {"messages": [{"role": "user", "content": prompt},
                             {"role": "assistant", "content": answer}]}

    def test_valid_disjoint_sets_pass(self):
        with tempfile.TemporaryDirectory() as directory:
            train = self.write(directory, "train.jsonl", [self.row("one"), self.row("two")])
            valid = self.write(directory, "valid.jsonl", [self.row("held out")])
            result = validate(train, valid, 2, 1)
            self.assertEqual(result["status"], "DATA_INTEGRITY_PASSED")
            self.assertEqual(result["exact_overlap"], 0)

    def test_exact_train_validation_overlap_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            shared = self.row("same")
            train = self.write(directory, "train.jsonl", [shared])
            valid = self.write(directory, "valid.jsonl", [shared])
            with self.assertRaisesRegex(ValueError, "LEAKAGE"):
                validate(train, valid, 1, 1)

    def test_duplicate_inside_one_split_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            duplicate = self.row("repeat")
            path = self.write(directory, "train.jsonl", [duplicate, duplicate])
            with self.assertRaisesRegex(ValueError, "duplicate"):
                load_rows(path)

    def test_bad_roles_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.jsonl"
            path.write_text(json.dumps({"messages": [{"role": "system", "content": "x"},
                                                       {"role": "assistant", "content": "y"}]}) + "\n",
                            encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "start with user"):
                load_rows(str(path))

    def test_empty_content_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.jsonl"
            path.write_text(json.dumps({"messages": [{"role": "user", "content": " "},
                                                       {"role": "assistant", "content": "y"}]}) + "\n",
                            encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "non-empty"):
                load_rows(str(path))

    def test_undersized_sets_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            train = self.write(directory, "train.jsonl", [self.row("one")])
            valid = self.write(directory, "valid.jsonl", [self.row("two")])
            with self.assertRaisesRegex(ValueError, "DATA_GATE_FAILED"):
                validate(train, valid, 2, 1)


if __name__ == "__main__":
    unittest.main()
