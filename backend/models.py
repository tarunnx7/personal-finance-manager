from typing import Optional

from pydantic import BaseModel, Field


class Transaction(BaseModel):
    amount: float = Field(gt=0)
    category: Optional[str] = None
    description: str
    date: str
    type: str


class Budget(BaseModel):
    category: str
    amount: float = Field(gt=0)
    month: int = Field(ge=1, le=12)
    year: int


class RecurringTransaction(BaseModel):
    amount: float = Field(gt=0)
    category: Optional[str] = None
    description: str
    type: str
    frequency: str
    next_date: str