import csv
import tempfile
import unittest
from pathlib import Path

from organizer import format_output, group_and_sort, load_csv, validate_records


def records_for_test():
    return [
        {"name": f"Business {number}", "city": "Example City", "state": "Texas"}
        for number in range(10)
    ]


class OrganizerTests(unittest.TestCase):
    def test_load_csv_trims_fields(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "input.csv"
            path.write_text("name,city,state\n Acme , Austin , Texas \n", encoding="utf-8")
            self.assertEqual(load_csv(path), [{"name": "Acme", "city": "Austin", "state": "Texas"}])

    def test_validation_requires_exactly_ten_records(self):
        with self.assertRaisesRegex(ValueError, "exactly 10"):
            validate_records(records_for_test()[:9])

    def test_validation_rejects_blank_field_and_invalid_state(self):
        records = records_for_test()
        records[0]["city"] = ""
        with self.assertRaisesRegex(ValueError, "city.*blank"):
            validate_records(records)
        records[0]["city"] = "Austin"
        records[0]["state"] = "TX"
        with self.assertRaisesRegex(ValueError, "full US state name"):
            validate_records(records)

    def test_validation_rejects_missing_column(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "input.csv"
            path.write_text("name,city\nAcme,Austin\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "state"):
                load_csv(path)

    def test_load_csv_rejects_extra_row_values(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "input.csv"
            path.write_text("name,city,state\nAcme,Austin,Texas,unexpected\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "extra column values"):
                load_csv(path)

    def test_load_csv_rejects_unmatched_quote_in_final_field(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "input.csv"
            path.write_text("name,city,state\nAcme,Austin,\"Texas\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Invalid CSV format"):
                load_csv(path)

    def test_grouping_and_output_are_sorted_with_counts(self):
        records = [
            {"name": "Zulu Co", "city": "Dallas", "state": "Texas"},
            {"name": "Alpha Co", "city": "Austin", "state": "Texas"},
            {"name": "Acme", "city": "Seattle", "state": "Washington"},
        ]
        output = format_output(group_and_sort(records))
        self.assertLess(output.index("Texas"), output.index("Washington"))
        self.assertLess(output.index("Alpha Co"), output.index("Zulu Co"))
        self.assertIn("Texas (2 businesses)", output)
        self.assertIn("Washington (1 business)", output)


if __name__ == "__main__":
    unittest.main()
