import csv
import io

from backend.database import get_connection
from backend.categorization import categorize_transaction


REQUIRED_COLUMNS = {
    "Date",
    "Description",
    "Amount",
    "Type"
}


def import_csv(file_content):

    text = file_content.decode("utf-8-sig")

    reader = csv.DictReader(
        io.StringIO(text)
    )

    if not reader.fieldnames:
        raise ValueError("CSV file has no header.")

    missing = REQUIRED_COLUMNS - set(reader.fieldnames)

    if missing:
        raise ValueError(
            f"Missing columns: {', '.join(missing)}"
        )

    connection = get_connection()
    cursor = connection.cursor()

    imported = 0
    skipped = 0

    for row in reader:

        try:

            amount = float(row["Amount"])

            transaction_type = row["Type"].strip().lower()

            if amount <= 0:
                skipped += 1
                continue

            if transaction_type not in {
                "income",
                "expense"
            }:
                skipped += 1
                continue

            description = row["Description"].strip()

            category = (
                row.get("Category") or ""
            ).strip()

            if not category:
                category = categorize_transaction(
                    description
                )

            cursor.execute("""
                INSERT INTO transactions
                (amount, category, description, date, type)
                VALUES (?, ?, ?, ?, ?)
            """, (
                amount,
                category,
                description,
                row["Date"].strip(),
                transaction_type
            ))

            imported += 1

        except (ValueError, TypeError):

            skipped += 1

    connection.commit()
    connection.close()

    return {
        "imported": imported,
        "skipped": skipped
    }