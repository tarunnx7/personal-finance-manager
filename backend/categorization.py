def categorize_transaction(description):
    description = description.lower()

    rules = {
        "food": [
            "swiggy",
            "zomato",
            "mcdonald",
            "restaurant",
            "dominos",
            "pizza",
            "food",
            "cafe",
        ],
        "travel": [
            "uber",
            "ola",
            "rapido",
            "metro",
            "flight",
            "airline",
            "train",
            "travel",
        ],
        "shopping": [
            "amazon",
            "flipkart",
            "myntra",
            "shopping",
        ],
        "entertainment": [
            "netflix",
            "spotify",
            "prime video",
            "youtube",
            "movie",
            "cinema",
        ],
        "bills": [
            "electricity",
            "water bill",
            "internet",
            "wifi",
            "phone bill",
            "mobile bill",
        ],
        "health": [
            "pharmacy",
            "hospital",
            "doctor",
            "medicine",
        ],
        "education": [
            "course",
            "udemy",
            "book",
            "education",
        ],
    }

    for category, keywords in rules.items():

        for keyword in keywords:

            if keyword in description:
                return category

    return "Other"