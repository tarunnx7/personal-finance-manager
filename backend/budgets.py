from backend.database import get_connection


def get_all_budgets(month=None, year=None):

    connection = get_connection()
    cursor = connection.cursor()

    query = """
        SELECT
            id,
            category,
            amount,
            month,
            year
        FROM budgets
        WHERE 1 = 1
    """

    parameters = []

    if month is not None:
        query += " AND month = ?"
        parameters.append(month)

    if year is not None:
        query += " AND year = ?"
        parameters.append(year)

    query += " ORDER BY year DESC, month DESC, category"

    cursor.execute(query, parameters)

    rows = cursor.fetchall()

    results = []

    for row in rows:

        cursor.execute("""
            SELECT COALESCE(SUM(amount), 0)
            FROM transactions
            WHERE type = 'expense'
            AND category = ?
            AND substr(date, 1, 7) = ?
        """, (
            row["category"],
            f"{row['year']:04d}-{row['month']:02d}"
        ))

        spent = cursor.fetchone()[0]

        remaining = row["amount"] - spent

        percentage = (
            (spent / row["amount"]) * 100
            if row["amount"] > 0
            else 0
        )

        results.append({
            "id": row["id"],
            "category": row["category"],
            # Actual budget limit entered by the user.
            # Keep "budget" for backwards compatibility.
            "amount": row["amount"],
            "budget": row["amount"],
            "spent": spent,
            "remaining": remaining,
            "percentage_used": round(percentage, 2),
            "over_budget": spent > row["amount"],
            "month": row["month"],
            "year": row["year"]
        })

    connection.close()

    return results


def get_budget(budget_id):

    budgets = get_all_budgets()

    for budget in budgets:
        if budget["id"] == budget_id:
            return budget

    return None


def create_budget(data):

    connection = get_connection()
    cursor = connection.cursor()

    try:

        cursor.execute("""
            INSERT INTO budgets
            (category, amount, month, year)
            VALUES (?, ?, ?, ?)
        """, (
            data["category"],
            data["amount"],
            data["month"],
            data["year"]
        ))

        budget_id = cursor.lastrowid

        connection.commit()

    except Exception:

        connection.close()
        raise

    connection.close()

    return get_budget(budget_id)


def update_budget(budget_id, data):

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        UPDATE budgets
        SET
            category = ?,
            amount = ?,
            month = ?,
            year = ?
        WHERE id = ?
    """, (
        data["category"],
        data["amount"],
        data["month"],
        data["year"],
        budget_id
    ))

    updated = cursor.rowcount > 0

    connection.commit()
    connection.close()

    if not updated:
        return None

    return get_budget(budget_id)


def delete_budget(budget_id):

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        DELETE FROM budgets
        WHERE id = ?
    """, (budget_id,))

    deleted = cursor.rowcount > 0

    connection.commit()
    connection.close()

    return deleted