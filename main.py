from transactions import (
    add_transaction,
    view_transactions,
    edit_transaction,
    delete_transaction
)

from reports import (
    total_expenses,
    total_income,
    show_balance,
    spending_by_category
)


while True:

    print("\n")
    print("===================================")
    print("      PERSONAL FINANCE MANAGER")
    print("===================================")

    print("1. Add Transaction")
    print("2. View Transactions")
    print("3. Edit Transaction")
    print("4. Delete Transaction")
    print("5. Total Expenses")
    print("6. Total Income")
    print("7. Balance")
    print("8. Spending by Category")
    print("9. Exit")

    choice = input("\nChoose an option: ")

    if choice == "1":
        add_transaction()

    elif choice == "2":
        view_transactions()

    elif choice == "3":
        edit_transaction()

    elif choice == "4":
        delete_transaction()

    elif choice == "5":
        total_expenses()

    elif choice == "6":
        total_income()

    elif choice == "7":
        show_balance()

    elif choice == "8":
        spending_by_category()

    elif choice == "9":
        print("Goodbye!")
        break

    else:
        print("Invalid option. Please choose 1-9.")