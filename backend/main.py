from fastapi.middleware.cors import CORSMiddleware
from typing import Optional

from fastapi import (
    FastAPI,
    HTTPException,
    Query,
    UploadFile,
    File
)

from backend.database import initialize_database

from backend.models import (
    Transaction,
    Budget,
    RecurringTransaction
)

from backend.transactions import (
    get_all_transactions,
    get_transaction,
    create_transaction,
    update_transaction,
    delete_transaction
)

from backend.reports import (
    get_total_expenses,
    get_total_income,
    get_balance,
    get_spending_by_category,
    get_monthly_report,
    get_all_monthly_reports
)

from backend.budgets import (
    get_all_budgets,
    create_budget,
    update_budget,
    delete_budget
)

from backend.recurring import (
    get_all_recurring,
    get_recurring,
    create_recurring,
    update_recurring,
    delete_recurring,
    generate_recurring_transaction,
    process_due_recurring_transactions
)

from backend.csv_import import import_csv

from backend.dashboard import get_dashboard_data


app = FastAPI(
    title="Personal Finance API",
    description="Personal Finance Manager Backend",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5174",
        "http://localhost:5173",
        "https://personal-finance-manager-demo.onrender.com",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# DATABASE
# ==========================================

initialize_database()


# ==========================================
# HOME
# ==========================================

@app.get("/")
def home():

    return {
        "message": "Personal Finance API is running!",
        "version": "2.0.0"
    }


# ==========================================
# TRANSACTIONS
# ==========================================

@app.get("/transactions")
def transactions(
    search: Optional[str] = None,
    category: Optional[str] = None,
    transaction_type: Optional[str] = Query(
        None,
        alias="type"
    ),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_amount: Optional[float] = None,
    max_amount: Optional[float] = None,
    sort_by: str = "date",
    order: str = "desc"
):

    process_due_recurring_transactions()

    return get_all_transactions(
        search=search,
        category=category,
        transaction_type=transaction_type,
        start_date=start_date,
        end_date=end_date,
        min_amount=min_amount,
        max_amount=max_amount,
        sort_by=sort_by,
        order=order
    )


@app.get("/transactions/{transaction_id}")
def single_transaction(transaction_id: int):

    transaction = get_transaction(
        transaction_id
    )

    if transaction is None:

        raise HTTPException(
            status_code=404,
            detail="Transaction not found"
        )

    return transaction


@app.post("/transactions")
def add_transaction(
    transaction: Transaction
):

    try:

        return create_transaction(
            transaction.model_dump()
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )


@app.put("/transactions/{transaction_id}")
def edit_transaction(
    transaction_id: int,
    transaction: Transaction
):

    try:

        updated = update_transaction(
            transaction_id,
            transaction.model_dump()
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    if updated is None:

        raise HTTPException(
            status_code=404,
            detail="Transaction not found"
        )

    return updated


@app.delete("/transactions/{transaction_id}")
def remove_transaction(
    transaction_id: int
):

    deleted = delete_transaction(
        transaction_id
    )

    if not deleted:

        raise HTTPException(
            status_code=404,
            detail="Transaction not found"
        )

    return {
        "message": "Transaction deleted successfully"
    }


# ==========================================
# REPORTS
# ==========================================

@app.get("/reports/expenses")
def expenses_report():

    process_due_recurring_transactions()

    return {
        "total_expenses": get_total_expenses()
    }


@app.get("/reports/income")
def income_report():

    process_due_recurring_transactions()

    return {
        "total_income": get_total_income()
    }


@app.get("/reports/balance")
def balance_report():

    process_due_recurring_transactions()

    return get_balance()


@app.get("/reports/categories")
def category_report():

    process_due_recurring_transactions()

    return get_spending_by_category()


@app.get("/reports/monthly")
def monthly_reports():

    process_due_recurring_transactions()

    return get_all_monthly_reports()


@app.get("/reports/monthly/{year}/{month}")
def monthly_report(
    year: int,
    month: int
):

    process_due_recurring_transactions()

    if month < 1 or month > 12:

        raise HTTPException(
            status_code=400,
            detail="Month must be between 1 and 12"
        )

    return get_monthly_report(
        year,
        month
    )


# ==========================================
# BUDGETS
# ==========================================

@app.get("/budgets")
def budgets(
    month: Optional[int] = None,
    year: Optional[int] = None
):

    process_due_recurring_transactions()

    return get_all_budgets(
        month,
        year
    )


@app.post("/budgets")
def add_budget(
    budget: Budget
):

    try:

        return create_budget(
            budget.model_dump()
        )

    except Exception:

        raise HTTPException(
            status_code=400,
            detail="Could not create budget. "
                   "A budget for this category/month "
                   "may already exist."
        )


@app.put("/budgets/{budget_id}")
def edit_budget(
    budget_id: int,
    budget: Budget
):

    updated = update_budget(
        budget_id,
        budget.model_dump()
    )

    if updated is None:

        raise HTTPException(
            status_code=404,
            detail="Budget not found"
        )

    return updated


@app.delete("/budgets/{budget_id}")
def remove_budget(
    budget_id: int
):

    deleted = delete_budget(
        budget_id
    )

    if not deleted:

        raise HTTPException(
            status_code=404,
            detail="Budget not found"
        )

    return {
        "message": "Budget deleted successfully"
    }


# ==========================================
# RECURRING TRANSACTIONS
# ==========================================

@app.get("/recurring")
def recurring_transactions():

    process_due_recurring_transactions()
    return get_all_recurring()


@app.get("/recurring/{recurring_id}")
def single_recurring(
    recurring_id: int
):

    recurring = get_recurring(
        recurring_id
    )

    if recurring is None:

        raise HTTPException(
            status_code=404,
            detail="Recurring transaction not found"
        )

    return recurring


@app.post("/recurring")
def add_recurring(
    recurring: RecurringTransaction
):

    try:

        created = create_recurring(
            recurring.model_dump()
        )
        process_due_recurring_transactions()
        return created

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )


@app.put("/recurring/{recurring_id}")
def edit_recurring(
    recurring_id: int,
    recurring: RecurringTransaction
):

    try:

        updated = update_recurring(
            recurring_id,
            recurring.model_dump()
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    if updated is None:

        raise HTTPException(
            status_code=404,
            detail="Recurring transaction not found"
        )

    return updated


@app.delete("/recurring/{recurring_id}")
def remove_recurring(
    recurring_id: int
):

    deleted = delete_recurring(
        recurring_id
    )

    if not deleted:

        raise HTTPException(
            status_code=404,
            detail="Recurring transaction not found"
        )

    return {
        "message": "Recurring transaction deleted successfully"
    }


@app.post("/recurring/{recurring_id}/generate")
def generate_recurring(
    recurring_id: int
):

    try:

        result = generate_recurring_transaction(
            recurring_id
        )

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    if result is None:

        raise HTTPException(
            status_code=404,
            detail="Recurring transaction not found"
        )

    return result


# ==========================================
# CSV IMPORT
# ==========================================

@app.post("/transactions/import-csv")
async def import_transactions_csv(
    file: UploadFile = File(...)
):

    if not file.filename.lower().endswith(".csv"):

        raise HTTPException(
            status_code=400,
            detail="Please upload a CSV file."
        )

    content = await file.read()

    try:

        return import_csv(content)

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )


# ==========================================
# DASHBOARD
# ==========================================

@app.get("/dashboard")
def dashboard(
    year: Optional[int] = None,
    month: Optional[int] = None
):

    process_due_recurring_transactions()

    if month is not None:

        if month < 1 or month > 12:

            raise HTTPException(
                status_code=400,
                detail="Month must be between 1 and 12"
            )

    return get_dashboard_data(
        year,
        month
    )