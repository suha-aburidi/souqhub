# SouqHub T03 — Group 12 / Bana

For a fresh analysis, copy the folder first so you preserve the original evidence. From Ubuntu in the copied directory run the following. Use Python 3.10 or later.

    mysql --host=127.0.0.1 -uapp -p --batch shopdb < analysis.sql > evidence.tsv
    python3 analyze.py

The Python script checks totals, reports mismatches and creates five CSVs. It assumes the eight course tables and treats the penultimate shared calendar month as complete for this dataset. Check the date ranges before reusing it.

Evidence.tsv contains eight consecutive result sets, each with a header. The first is the server timestamp and version, then approximate table sizes, exact row counts, foreign keys, tenants, stores, monthly order groups and monthly event groups. Data and secondary index allocation may change with InnoDB statistics. Counted rows and group totals use the same consistent snapshot.

The lab uses scale 0.2. Use the full dataset for final scale claims and verify date coverage and store IDs before comparing. T03 supports the schema and T06 design discussion. It is not a standalone graded objective on the final rubric.
