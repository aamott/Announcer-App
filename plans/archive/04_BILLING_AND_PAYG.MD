# 04_BILLING_AND_PAYG.md

# Billing Principles

Stripe is the billing source of truth.

Supabase data is informational only.

---

# Subscription Tiers

Free

* 2 widgets
* 1 collaborator
* No PAYG

Standard

* 5 widgets
* 5 collaborators
* PAYG available

Premium

* 10 widgets
* Unlimited collaborators
* PAYG available

---

# Included Usage

Each tier includes a monthly view allowance.

View limits are configurable.

---

# Billable View

A billable view occurs when:

* Widget loads successfully
* Data is delivered successfully
* Request is not entirely satisfied from browser cache

---

# PAYG

Disabled by default.

User must:

* Enable PAYG
* Configure spending cap
* Confirm activation

---

# Spending Cap

User-defined maximum monthly spend.

Includes:

* Subscription fees
* PAYG charges

---

# Notifications

80%

* Email warning
* Dashboard warning

90%

* Email warning
* Dashboard warning

100%

* Disable additional billable usage

---

# Restricted Widget State

At spending cap:

Display:

```text
Announcements temporarily unavailable.
```

Do not serve additional billable content. Update the text per widget type.

---

# Threshold Billing

Goal:

Reduce unpaid balances.

Threshold:

$5.00

When exceeded:

* Create invoice
* Finalize invoice
* Attempt payment

---

# End-of-Cycle Billing

Remaining usage below threshold is billed normally with subscription renewal.

---

# Stripe Events

Track:

* Subscription created
* Subscription changed
* Payment succeeded
* Payment failed
* Usage reported
* Invoice finalized

---

# Billing Test Harness

Required.

Generate:

* 10 views
* 100 views
* 1000 views
* 10000 views

Without requiring real traffic.

---

# Required Tests

Unit Tests

* Usage calculations
* Spending caps

Integration Tests

* Stripe reporting
* Threshold billing

End-to-End Tests

* User signup
* Subscription
* Usage generation
* Threshold invoice
* Spending cap enforcement
