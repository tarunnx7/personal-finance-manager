from database import get_connection


def total_expenses():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT SUM(amount)
        FROM transactions
        WHERE type = 'expense'
    """)

    result = cursor.fetchone()

    connection.close()

    total = result[0] or 0

    print(f"\nTotal expenses: ₹{total:.2f}")


def total_income():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT SUM(amount)
        FROM transactions
        WHERE type = 'income'
    """)

    result = cursor.fetchone()

    connection.close()

    total = result[0] or 0

    print(f"\nTotal income: ₹{total:.2f}")


def show_balance():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            SUM(
                CASE
                    WHEN type = 'income'
                    THEN amount
                    ELSE 0
                END
            ),
            SUM(
                CASE
                    WHEN type = 'expense'
                    THEN amount
                    ELSE 0
                END
            )
        FROM transactions
    """)

    income, expenses = cursor.fetchone()

    connection.close()

    income = income or 0
    expenses = expenses or 0

    balance = income - expenses

    print("\n----- Financial Summary -----")
    print(f"Total Income:   ₹{income:.2f}")
    print(f"Total Expenses: ₹{expenses:.2f}")
    print("-----------------------------")
    print(f"Balance:        ₹{balance:.2f}")


def spending_by_category():

    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT
            category,
            SUM(amount)
        FROM transactions
        WHERE type = 'expense'
        GROUP BY category
        ORDER BY SUM(amount) DESC
    """)

    results = cursor.fetchall()

    connection.close()

    print("\n----- Spending by Category -----")

    if not results:
        print("No expenses found.")
        return

    for category, total in results:
        print(f"{category}: ₹{total:.2f}")