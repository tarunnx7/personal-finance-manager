from datetime import date, timedelta

from backend.database import get_connection
from backend.categorization import categorize_transaction


VALID_TYPES = {"income", "expense"}

VALID_FREQUENCIES = {
    "weekly",
    "monthly",
    "yearly"
}


def get_all_recurring():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            id,
            amount,
            category,
            description,
            type,
            frequency,
            next_date
        FROM recurring_transactions
        ORDER BY next_date
    """)

    rows = cursor.fetchall()

    connection.close()

    return [dict(row) for row in rows]


def get_recurring(recurring_id):

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            id,
            amount,
            category,
            description,
            type,
            frequency,
            next_date
        FROM recurring_transactions
        WHERE id = ?
    """, (recurring_id,))

    row = cursor.fetchone()

    connection.close()

    if row is None:
        return None

    return dict(row)


def create_recurring(data):

    transaction_type = data["type"].lower()
    frequency = data["frequency"].lower()

    if transaction_type not in VALID_TYPES:
        raise ValueError("Type must be income or expense.")

    if frequency not in VALID_FREQUENCIES:
        raise ValueError(
            "Frequency must be weekly, monthly, or yearly."
        )

    category = data.get("category")

    if not category or not category.strip():
        category = categorize_transaction(
            data["description"]
        )

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        INSERT INTO recurring_transactions
        (amount, category, description, type, frequency, next_date)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        data["amount"],
        category,
        data["description"],
        transaction_type,
        frequency,
        data["next_date"]
    ))

    recurring_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return get_recurring(recurring_id)


def update_recurring(recurring_id, data):

    transaction_type = data["type"].lower()
    frequency = data["frequency"].lower()

    if transaction_type not in VALID_TYPES:
        raise ValueError("Type must be income or expense.")

    if frequency not in VALID_FREQUENCIES:
        raise ValueError(
            "Frequency must be weekly, monthly, or yearly."
        )

    category = data.get("category")

    if not category or not category.strip():
        category = categorize_transaction(
            data["description"]
        )

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        UPDATE recurring_transactions
        SET
            amount = ?,
            category = ?,
            description = ?,
            type = ?,
            frequency = ?,
            next_date = ?
        WHERE id = ?
    """, (
        data["amount"],
        category,
        data["description"],
        transaction_type,
        frequency,
        data["next_date"],
        recurring_id
    ))

    updated = cursor.rowcount > 0

    connection.commit()
    connection.close()

    if not updated:
        return None

    return get_recurring(recurring_id)


def delete_recurring(recurring_id):

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        DELETE FROM recurring_transactions
        WHERE id = ?
    """, (recurring_id,))

    deleted = cursor.rowcount > 0

    connection.commit()
    connection.close()

    return deleted


def advance_date(current_date, frequency):

    year, month, day = map(
        int,
        current_date.split("-")
    )

    current = date(year, month, day)

    if frequency == "weekly":
        next_value = current + timedelta(days=7)

    elif frequency == "monthly":

        if month == 12:
            next_value = date(year + 1, 1, day)
        else:
            next_value = date(year, month + 1, day)

    else:
        next_value = date(year + 1, month, day)

    return next_value.isoformat()


def generate_recurring_transaction(recurring_id):

    recurring = get_recurring(recurring_id)

    if recurring is None:
        return None

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        INSERT INTO transactions
        (amount, category, description, date, type)
        VALUES (?, ?, ?, ?, ?)
    """, (
        recurring["amount"],
        recurring["category"],
        recurring["description"],
        recurring["next_date"],
        recurring["type"]
    ))

    transaction_id = cursor.lastrowid

    new_next_date = advance_date(
        recurring["next_date"],
        recurring["frequency"]
    )

    cursor.execute("""
        UPDATE recurring_transactions
        SET next_date = ?
        WHERE id = ?
    """, (
        new_next_date,
        recurring_id
    ))

    connection.commit()
    connection.close()

    return {
        "transaction_id": transaction_id,
        "recurring_id": recurring_id,
        "next_date": new_next_date
    }