# US Business Organizer

A small Python command-line tool that reads ten US business records from CSV, groups them by state, and prints an alphabetically sorted report.

## Requirements

- Python 3.9 or newer
- No third-party packages

## Input format

The CSV must have `name`, `city`, and `state` columns and exactly ten complete business records. Use full state names, such as `California`. The supplied `businesses.csv` contains ten example records.

## Run

From the project directory:

```powershell
python organizer.py
```

To use another CSV file:

```powershell
python organizer.py path\to\businesses.csv
```

The report sorts state sections alphabetically and business names alphabetically within each section. Invalid input produces an explanatory error.

## Tests

```powershell
python -m unittest discover -s tests -v
```

## AI usage

I used AI to turn the task requirements into a small CLI design and identify input-validation and sorting cases to cover. AI assisted with drafting the modular CSV loading, validation, grouping, formatting, and unit-test structure. I reviewed the implementation and sample records, then ran the tests and CLI locally to check the output. The final code uses Python's standard library and no external services.
