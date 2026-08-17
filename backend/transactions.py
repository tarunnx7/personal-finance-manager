from .database import get_connection


def get_all_transactions():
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
        ORDER BY date DESC, id DESC
    """)

    rows = cursor.fetchall()
    connection.close()

    return [
        {
            "id": row[0],
            "amount": row[1],
            "category": row[2],
            "description": row[3],
            "date": row[4],
            "type": row[5]
        }
        for row in rows
    ]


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

    return {
        "id": row[0],
        "amount": row[1],
        "category": row[2],
        "description": row[3],
        "date": row[4],
        "type": row[5]
    }


def create_transaction(data):
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        INSERT INTO transactions
        (amount, category, description, date, type)
        VALUES (?, ?, ?, ?, ?)
    """, (
        data["amount"],
        data["category"],
        data["description"],
        data["date"],
        data["type"]
    ))

    transaction_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return get_transaction(transaction_id)


def update_transaction(transaction_id, data):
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
        data["category"],
        data["description"],
        data["date"],
        data["type"],
        transaction_id
    ))

    if cursor.rowcount == 0:
        connection.close()
        return None

    connection.commit()
    connection.close()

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