from backend.database import get_connection
from backend.reports import (
    get_balance,
    get_spending_by_category,
    get_all_monthly_reports
)


def get_dashboard_data(year=None, month=None):

    connection = get_connection()
    cursor = connection.cursor()

    # Recent transactions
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
        LIMIT 10
    """)

    recent_transactions = [
        dict(row)
        for row in cursor.fetchall()
    ]

    # Current month budgets
    budget_query = """
        SELECT
            id,
            category,
            amount,
            month,
            year
        FROM budgets
    """

    parameters = []

    if year is not None and month is not None:

        budget_query += """
            WHERE year = ?
            AND month = ?
        """

        parameters = [year, month]

    cursor.execute(
        budget_query,
        parameters
    )

    budget_rows = cursor.fetchall()

    budget_status = []

    for budget in budget_rows:

        cursor.execute("""
            SELECT COALESCE(SUM(amount), 0)
            FROM transactions
            WHERE type = 'expense'
            AND category = ?
            AND substr(date, 1, 7) = ?
        """, (
            budget["category"],
            f"{budget['year']:04d}-{budget['month']:02d}"
        ))

        spent = cursor.fetchone()[0]

        percentage = (
            spent / budget["amount"] * 100
            if budget["amount"] > 0
            else 0
        )

        budget_status.append({
            "id": budget["id"],
            "category": budget["category"],
            "budget": budget["amount"],
            "spent": spent,
            "remaining": budget["amount"] - spent,
            "percentage_used": round(
                percentage,
                2
            ),
            "over_budget": spent > budget["amount"]
        })

    connection.close()

    return {
        "summary": get_balance(),
        "spending_by_category": (
            get_spending_by_category()
        ),
        "monthly_trends": (
            get_all_monthly_reports()
        ),
        "budget_status": budget_status,
        "recent_transactions": recent_transactions
    }