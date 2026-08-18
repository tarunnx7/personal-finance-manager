from backend.database import get_connection
from backend.categorization import categorize_transaction


VALID_TYPES = {"income", "expense"}

VALID_SORT_FIELDS = {
    "date": "date",
    "amount": "amount",
    "category": "category",
    "id": "id"
}


def get_all_transactions(
    search=None,
    category=None,
    transaction_type=None,
    start_date=None,
    end_date=None,
    min_amount=None,
    max_amount=None,
    sort_by="date",
    order="desc"
):
    connection = get_connection()
    cursor = connection.cursor()

    query = """
        SELECT
            id,
            amount,
            category,
            description,
            date,
            type
        FROM transactions
        WHERE 1 = 1
    """

    parameters = []

    if search:
        query += """
            AND description LIKE ?
        """
        parameters.append(f"%{search}%")

    if category:
        query += """
            AND category = ?
        """
        parameters.append(category)

    if transaction_type:
        query += """
            AND type = ?
        """
        parameters.append(transaction_type)

    if start_date:
        query += """
            AND date >= ?
        """
        parameters.append(start_date)

    if end_date:
        query += """
            AND date <= ?
        """
        parameters.append(end_date)

    if min_amount is not None:
        query += """
            AND amount >= ?
        """
        parameters.append(min_amount)

    if max_amount is not None:
        query += """
            AND amount <= ?
        """
        parameters.append(max_amount)

    sort_column = VALID_SORT_FIELDS.get(sort_by, "date")

    sort_order = "ASC" if order.lower() == "asc" else "DESC"

    query += f"""
        ORDER BY {sort_column} {sort_order}, id DESC
    """

    cursor.execute(query, parameters)

    rows = cursor.fetchall()

    connection.close()

    return [dict(row) for row in rows]


def get_transaction(transaction_id):
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            id,
            amount,
            category,
            description,
            date,
            type
        FROM transactions
        WHERE id = ?
    """, (transaction_id,))

    row = cursor.fetchone()

    connection.close()

    if row is None:
        return None

    return dict(row)


def create_transaction(data):
    transaction_type = data["type"].lower()

    if transaction_type not in VALID_TYPES:
        raise ValueError("Type must be income or expense.")

    category = data.get("category")

    if not category or not category.strip():
        category = categorize_transaction(
            data["description"]
        )

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        INSERT INTO transactions
        (amount, category, description, date, type)
        VALUES (?, ?, ?, ?, ?)
    """, (
        data["amount"],
        category,
        data["description"],
        data["date"],
        transaction_type
    ))

    transaction_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return get_transaction(transaction_id)


def update_transaction(transaction_id, data):
    transaction_type = data["type"].lower()

    if transaction_type not in VALID_TYPES:
        raise ValueError("Type must be income or expense.")

    category = data.get("category")

    if not category or not category.strip():
        category = categorize_transaction(
            data["description"]
        )

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        UPDATE transactions
        SET
            amount = ?,
            category = ?,
            description = ?,
            date = ?,
            type = ?
        WHERE id = ?
    """, (
        data["amount"],
        category,
        data["description"],
        data["date"],
        transaction_type,
        transaction_id
    ))

    updated = cursor.rowcount > 0

    connection.commit()
    connection.close()

    if not updated:
        return None

    return get_transaction(transaction_id)


def delete_transaction(transaction_id):
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        DELETE FROM transactions
        WHERE id = ?
    """, (transaction_id,))

    deleted = cursor.rowcount > 0

    connection.commit()
    connection.close()

    return deleted