from database import get_connection


def add_transaction():

    connection = get_connection()
    cursor = connection.cursor()

    print("\n----- Add Transaction -----")
    print("1. Expense")
    print("2. Income")

    choice = input("Choose transaction type: ")

    if choice == "1":
        transaction_type = "expense"

    elif choice == "2":
        transaction_type = "income"

    else:
        print("Invalid transaction type.")
        connection.close()
        return

    try:
        amount = float(input("Enter amount: "))
    except ValueError:
        print("Amount must be a number.")
        connection.close()
        return

    category = input("Enter category: ")
    description = input("Enter description: ")
    date = input("Enter date (YYYY-MM-DD): ")

    cursor.execute("""
        INSERT INTO transactions
        (amount, category, description, date, type)
        VALUES (?, ?, ?, ?, ?)
    """, (
        amount,
        category,
        description,
        date,
        transaction_type
    ))

    connection.commit()
    connection.close()

    print("Transaction added successfully!")


def view_transactions():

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

    transactions = cursor.fetchall()

    connection.close()

    print("\n----- Your Transactions -----")

    if not transactions:
        print("No transactions found.")
        return

    for transaction in transactions:

        print(
            f"ID: {transaction[0]} | "
            f"₹{transaction[1]:.2f} | "
            f"{transaction[2]} | "
            f"{transaction[3]} | "
            f"{transaction[4]} | "
            f"{transaction[5]}"
        )


def edit_transaction():

    connection = get_connection()
    cursor = connection.cursor()

    try:
        transaction_id = int(
            input("Enter transaction ID: ")
        )
    except ValueError:
        print("ID must be a number.")
        connection.close()
        return

    cursor.execute("""
        SELECT
            amount,
            category,
            description,
            date,
            type
        FROM transactions
        WHERE id = ?
    """, (transaction_id,))

    transaction = cursor.fetchone()

    if transaction is None:
        print("Transaction not found.")
        connection.close()
        return

    print("\nCurrent transaction:")
    print(f"Amount: ₹{transaction[0]:.2f}")
    print(f"Category: {transaction[1]}")
    print(f"Description: {transaction[2]}")
    print(f"Date: {transaction[3]}")
    print(f"Type: {transaction[4]}")

    try:
        amount = float(
            input("\nEnter new amount: ")
        )
    except ValueError:
        print("Amount must be a number.")
        connection.close()
        return

    category = input("Enter new category: ")
    description = input("Enter new description: ")
    date = input("Enter new date (YYYY-MM-DD): ")

    cursor.execute("""
        UPDATE transactions
        SET
            amount = ?,
            category = ?,
            description = ?,
            date = ?
        WHERE id = ?
    """, (
        amount,
        category,
        description,
        date,
        transaction_id
    ))

    connection.commit()
    connection.close()

    print("Transaction updated successfully!")


def delete_transaction():

    connection = get_connection()
    cursor = connection.cursor()

    try:
        transaction_id = int(
            input("Enter transaction ID: ")
        )
    except ValueError:
        print("ID must be a number.")
        connection.close()
        return

    cursor.execute("""
        SELECT
            amount,
            category,
            description,
            date,
            type
        FROM transactions
        WHERE id = ?
    """, (transaction_id,))

    transaction = cursor.fetchone()

    if transaction is None:
        print("Transaction not found.")
        connection.close()
        return

    print("\nTransaction to delete:")
    print(f"Amount: ₹{transaction[0]:.2f}")
    print(f"Category: {transaction[1]}")
    print(f"Description: {transaction[2]}")
    print(f"Date: {transaction[3]}")
    print(f"Type: {transaction[4]}")

    confirmation = input(
        "\nAre you sure? (y/n): "
    )

    if confirmation.lower() != "y":
        print("Deletion cancelled.")
        connection.close()
        return

    cursor.execute("""
        DELETE FROM transactions
        WHERE id = ?
    """, (transaction_id,))

    connection.commit()
    connection.close()

    print("Transaction deleted successfully!")