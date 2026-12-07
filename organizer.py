"""Group a ten-record business CSV by state and print a sorted report."""

import argparse
import csv
from collections import defaultdict
from pathlib import Path


VALID_STATES = {
    "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
    "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho",
    "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana",
    "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
    "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
    "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina",
    "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania",
    "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas",
    "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin",
    "Wyoming",
}
REQUIRED_COLUMNS = ("name", "city", "state")
EXPECTED_RECORDS = 10


def load_csv(path):
    """Load business rows from a CSV file, preserving values for validation."""
    try:
        with Path(path).open("r", encoding="utf-8-sig", newline="") as csv_file:
            reader = csv.DictReader(csv_file, restkey="_extra_fields", strict=True)
            if reader.fieldnames is None:
                raise ValueError("CSV is empty or missing its header row.")
            missing = set(REQUIRED_COLUMNS) - set(reader.fieldnames)
            if missing:
                raise ValueError("CSV is missing required columns: " + ", ".join(sorted(missing)))
            extra_columns = set(reader.fieldnames) - set(REQUIRED_COLUMNS)
            if extra_columns:
                raise ValueError("CSV contains unexpected columns: " + ", ".join(sorted(extra_columns)))
            records = []
            for row in reader:
                if row.get("_extra_fields") is not None:
                    raise ValueError(f"Row {reader.line_num}: contains unexpected extra column values.")
                records.append(
                    {column: (row.get(column) or "").strip() for column in REQUIRED_COLUMNS}
                )
            return records
    except OSError as error:
        raise ValueError(f"Could not read CSV file '{path}': {error}") from error
    except csv.Error as error:
        raise ValueError(f"Invalid CSV format in '{path}': {error}") from error


def validate_records(records):
    """Require exactly ten complete records with recognized full state names."""
    if len(records) != EXPECTED_RECORDS:
        raise ValueError(f"CSV must contain exactly {EXPECTED_RECORDS} business records; found {len(records)}.")
    for row_number, record in enumerate(records, start=2):
        for column in REQUIRED_COLUMNS:
            if not record[column]:
                raise ValueError(f"Row {row_number}: '{column}' must not be blank.")
        if record["state"] not in VALID_STATES:
            raise ValueError(
                f"Row {row_number}: '{record['state']}' is not a valid full US state name."
            )


def group_and_sort(records):
    """Return state groups sorted by state and business name."""
    groups = defaultdict(list)
    for record in records:
        groups[record["state"]].append(record)
    return {
        state: sorted(businesses, key=lambda business: business["name"].casefold())
        for state, businesses in sorted(groups.items())
    }


def format_output(groups):
    """Format grouped businesses as readable state sections."""
    sections = []
    for state, businesses in groups.items():
        noun = "business" if len(businesses) == 1 else "businesses"
        lines = [f"{state} ({len(businesses)} {noun})"]
        lines.extend(f"  - {business['name']} - {business['city']}" for business in businesses)
        sections.append("\n".join(lines))
    return "\n\n".join(sections)


def main():
    parser = argparse.ArgumentParser(description="Group ten US businesses by state.")
    parser.add_argument("csv_file", nargs="?", default="businesses.csv", help="input CSV (default: businesses.csv)")
    args = parser.parse_args()
    try:
        records = load_csv(args.csv_file)
        validate_records(records)
        print(format_output(group_and_sort(records)))
    except ValueError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
