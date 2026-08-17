from backend.database import get_connection


def get_total_expenses():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT COALESCE(SUM(amount), 0)
        FROM transactions
        WHERE type = 'expense'
    """)

    total = cursor.fetchone()[0]

    connection.close()

    return total


def get_total_income():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT COALESCE(SUM(amount), 0)
        FROM transactions
        WHERE type = 'income'
    """)

    total = cursor.fetchone()[0]

    connection.close()

    return total


def get_balance():

    income = get_total_income()
    expenses = get_total_expenses()

    savings = income - expenses

    if income > 0:
        savings_rate = (savings / income) * 100
    else:
        savings_rate = 0

    return {
        "income": income,
        "expenses": expenses,
        "balance": savings,
        "savings": savings,
        "savings_rate": round(savings_rate, 2)
    }


def get_spending_by_category():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            category,
            SUM(amount) AS amount
        FROM transactions
        WHERE type = 'expense'
        GROUP BY category
        ORDER BY amount DESC
    """)

    rows = cursor.fetchall()

    connection.close()

    return [dict(row) for row in rows]


def get_monthly_report(year, month):

    month_string = f"{year:04d}-{month:02d}"

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            COALESCE(
                SUM(
                    CASE
                        WHEN type = 'income'
                        THEN amount
                        ELSE 0
                    END
                ), 0
            ) AS income,

            COALESCE(
                SUM(
                    CASE
                        WHEN type = 'expense'
                        THEN amount
                        ELSE 0
                    END
                ), 0
            ) AS expenses

        FROM transactions

        WHERE substr(date, 1, 7) = ?
    """, (month_string,))

    row = cursor.fetchone()

    connection.close()

    income = row["income"]
    expenses = row["expenses"]

    savings = income - expenses

    if income > 0:
        savings_rate = (savings / income) * 100
    else:
        savings_rate = 0

    return {
        "year": year,
        "month": month,
        "income": income,
        "expenses": expenses,
        "savings": savings,
        "savings_rate": round(savings_rate, 2)
    }


def get_all_monthly_reports():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            substr(date, 1, 7) AS month,

            COALESCE(
                SUM(
                    CASE
                        WHEN type = 'income'
                        THEN amount
                        ELSE 0
                    END
                ), 0
            ) AS income,

            COALESCE(
                SUM(
                    CASE
                        WHEN type = 'expense'
                        THEN amount
                        ELSE 0
                    END
                ), 0
            ) AS expenses

        FROM transactions

        GROUP BY substr(date, 1, 7)

        ORDER BY month
    """)

    rows = cursor.fetchall()

    connection.close()

    results = []

    for row in rows:

        income = row["income"]
        expenses = row["expenses"]

        savings = income - expenses

        if income > 0:
            savings_rate = (savings / income) * 100
        else:
            savings_rate = 0

        results.append({
            "month": row["month"],
            "income": income,
            "expenses": expenses,
            "savings": savings,
            "savings_rate": round(savings_rate, 2)
        })

    return results