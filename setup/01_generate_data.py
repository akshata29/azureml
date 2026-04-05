"""
Step 1 - Generate synthetic customer churn dataset.

Outputs:
  data/customers_train.csv     -- 4000 rows used for model training
  data/customers_batch.parquet -- 100 rows simulating a batch scoring payload
                                  (includes CustomerId for output tracking)

Run: python setup/01_generate_data.py
"""

import pathlib
import numpy as np
import pandas as pd

SEED = 42
N_CUSTOMERS = 5_000
ROOT = pathlib.Path(__file__).parent.parent
OUTPUT_DIR = ROOT / "data"
OUTPUT_DIR.mkdir(exist_ok=True)


def generate_customers(n: int, seed: int = SEED) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    customer_ids = [f"C{i:05d}" for i in range(1, n + 1)]
    age = rng.integers(18, 76, size=n)
    tenure_months = rng.integers(1, 85, size=n)
    monthly_charges = rng.uniform(20.0, 120.0, size=n).round(2)
    num_products = rng.integers(1, 6, size=n)
    has_internet = rng.choice([0, 1], size=n, p=[0.2, 0.8])
    has_phone = rng.choice([0, 1], size=n, p=[0.3, 0.7])
    contract_type = rng.choice(
        ["Month-to-Month", "One Year", "Two Year"],
        size=n,
        p=[0.55, 0.25, 0.20],
    )
    support_tickets = rng.integers(0, 11, size=n)
    total_charges = (
        monthly_charges * tenure_months + rng.normal(0, 50, size=n)
    ).clip(0).round(2)

    # Churn probability driven by realistic signals:
    #   short tenure  -> higher churn
    #   month-to-month contract -> higher churn
    #   high support tickets -> higher churn
    #   more products -> lower churn (lock-in)
    contract_weight = np.where(
        contract_type == "Month-to-Month", 1.2,
        np.where(contract_type == "One Year", 0.3, 0.05)
    )

    logit = (
        -2.8
        + 0.03 * (80 - age)
        + 0.04 * (84 - tenure_months)
        + 0.012 * monthly_charges
        + 0.90 * contract_weight
        + 0.18 * support_tickets
        - 0.25 * num_products
        + rng.normal(0, 0.5, size=n)
    )
    prob_churn = 1.0 / (1.0 + np.exp(-logit))
    churned = (rng.uniform(size=n) < prob_churn).astype(int)

    return pd.DataFrame({
        "CustomerId":       customer_ids,
        "age":              age,
        "tenure_months":    tenure_months,
        "monthly_charges":  monthly_charges,
        "num_products":     num_products,
        "has_internet":     has_internet,
        "has_phone":        has_phone,
        "contract_type":    contract_type,
        "support_tickets":  support_tickets,
        "total_charges":    total_charges,
        "churned":          churned,
    })


def main():
    df = generate_customers(N_CUSTOMERS)

    train = df.sample(frac=0.8, random_state=SEED)
    train_path = OUTPUT_DIR / "customers_train.csv"
    train.to_csv(train_path, index=False)
    print(f"[+] Training data  -> {train_path}  ({len(train):,} rows)")

    # Batch input: unseen customers, keep CustomerId for output tracking.
    # Drop 'churned' label since this simulates inference time (label unknown).
    batch = df.drop(index=train.index).head(100).drop(columns=["churned"]).copy()
    batch_path = OUTPUT_DIR / "customers_batch.parquet"
    batch.to_parquet(batch_path, index=False)
    print(f"[+] Batch input    -> {batch_path}  ({len(batch):,} rows)")

    print(f"\nChurn rate (full dataset): {df['churned'].mean():.1%}")
    print("\nSample rows:")
    print(df.head(5).to_string(index=False))


if __name__ == "__main__":
    main()
