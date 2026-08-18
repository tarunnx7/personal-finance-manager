import calendar
from datetime import date, timedelta

from backend.database import get_connection
from backend.categorization import categorize_transaction


VALID_TYPES = {"income", "expense"}
VALID_FREQUENCIES = {"daily", "weekly", "monthly", "yearly"}


def get_all_recurring():
    connection = get_connection()
    cursor = connection.cursor()
    cursor.execute("""
        SELECT id, amount, category, description, type, frequency, next_date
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
        SELECT id, amount, category, description, type, frequency, next_date
        FROM recurring_transactions
        WHERE id = ?
    """, (recurring_id,))
    row = cursor.fetchone()
    connection.close()
    return dict(row) if row else None


def _validate(data):
    transaction_type = str(data["type"]).lower()
    frequency = str(data["frequency"]).lower()
    if transaction_type not in VALID_TYPES:
        raise ValueError("Type must be income or expense.")
    if frequency not in VALID_FREQUENCIES:
        raise ValueError("Frequency must be daily, weekly, monthly, or yearly.")
    return transaction_type, frequency


def create_recurring(data):
    transaction_type, frequency = _validate(data)
    category = data.get("category")
    if not category or not category.strip():
        category = categorize_transaction(data["description"])

    connection = get_connection()
    cursor = connection.cursor()
    cursor.execute("""
        INSERT INTO recurring_transactions
        (amount, category, description, type, frequency, next_date)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        data["amount"], category, data["description"], transaction_type,
        frequency, data["next_date"]
    ))
    recurring_id = cursor.lastrowid
    connection.commit()
    connection.close()
    return get_recurring(recurring_id)


def update_recurring(recurring_id, data):
    transaction_type, frequency = _validate(data)
    category = data.get("category")
    if not category or not category.strip():
        category = categorize_transaction(data["description"])

    connection = get_connection()
    cursor = connection.cursor()
    cursor.execute("""
        UPDATE recurring_transactions
        SET amount = ?, category = ?, description = ?, type = ?, frequency = ?, next_date = ?
        WHERE id = ?
    """, (
        data["amount"], category, data["description"], transaction_type,
        frequency, data["next_date"], recurring_id
    ))
    updated = cursor.rowcount > 0
    connection.commit()
    connection.close()
    return get_recurring(recurring_id) if updated else None


def delete_recurring(recurring_id):
    connection = get_connection()
    cursor = connection.cursor()
    cursor.execute("DELETE FROM recurring_transactions WHERE id = ?", (recurring_id,))
    deleted = cursor.rowcount > 0
    connection.commit()
    connection.close()
    return deleted


def advance_date(current_date, frequency):
    year, month, day = map(int, current_date.split("-"))
    current = date(year, month, day)

    if frequency == "daily":
        next_value = current + timedelta(days=1)
    elif frequency == "weekly":
        next_value = current + timedelta(days=7)
    elif frequency == "monthly":
        if month == 12:
            next_year, next_month = year + 1, 1
        else:
            next_year, next_month = year, month + 1
        safe_day = min(day, calendar.monthrange(next_year, next_month)[1])
        next_value = date(next_year, next_month, safe_day)
    else:
        safe_day = min(day, calendar.monthrange(year + 1, month)[1])
        next_value = date(year + 1, month, safe_day)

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
        recurring["amount"], recurring["category"], recurring["description"],
        recurring["next_date"], recurring["type"]
    ))
    transaction_id = cursor.lastrowid

    new_next_date = advance_date(recurring["next_date"], recurring["frequency"])
    cursor.execute("""
        UPDATE recurring_transactions
        SET next_date = ?
        WHERE id = ?
    """, (new_next_date, recurring_id))

    connection.commit()
    connection.close()

    return {
        "transaction_id": transaction_id,
        "recurring_id": recurring_id,
        "next_date": new_next_date,
    }


def process_due_recurring_transactions(as_of=None):
    """Generate every recurring occurrence whose next_date is due.

    This is safe to call whenever transactions/analytics are requested.
    Each generated occurrence is inserted into the real transactions table,
    and next_date is advanced until it is in the future.
    """
    if as_of is None:
        as_of = date.today()
    elif isinstance(as_of, str):
        as_of = date.fromisoformat(as_of)

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT id, amount, category, description, type, frequency, next_date
        FROM recurring_transactions
        WHERE next_date <= ?
        ORDER BY next_date, id
    """, (as_of.isoformat(),))

    due_rows = cursor.fetchall()
    generated = []

    for row in due_rows:
        recurring = dict(row)
        next_date = recurring["next_date"]

        # Catch up every missed occurrence, including today's occurrence.
        while next_date <= as_of.isoformat():
            cursor.execute("""
                INSERT INTO transactions
                (amount, category, description, date, type)
                VALUES (?, ?, ?, ?, ?)
            """, (
                recurring["amount"],
                recurring["category"],
                recurring["description"],
                next_date,
                recurring["type"],
            ))

            generated.append({
                "transaction_id": cursor.lastrowid,
                "recurring_id": recurring["id"],
                "date": next_date,
            })

            next_date = advance_date(next_date, recurring["frequency"])

        cursor.execute("""
            UPDATE recurring_transactions
            SET next_date = ?
            WHERE id = ?
        """, (next_date, recurring["id"]))

    connection.commit()
    connection.close()

    return generated