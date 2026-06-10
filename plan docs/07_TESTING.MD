# 07_TESTING.md

# Testing Philosophy

Features are not complete until automated tests exist.

---

# Unit Tests

Required for:

* Utility functions
* Permission checks
* Usage calculations
* Analytics calculations

---

# Integration Tests

Required for:

* Supabase
* Stripe
* Authentication
* Permissions

---

# End-to-End Tests

Required for:

* User onboarding
* Widget creation
* Widget sharing
* Announcement publishing
* Subscription upgrades
* PAYG billing

---

# Critical Paths

The following flows must always be tested:

1. User signup

2. Widget creation

3. Announcement publishing

4. Widget rendering

5. Collaborator invitation

6. Ownership transfer

7. Subscription upgrade

8. PAYG activation

9. Spending cap enforcement

10. Threshold billing

---

# Regression Tests

All bugs must receive:

* Reproduction test
* Fix
* Regression test

Before issue closure.

---

# Test Environment

Must support:

* Stripe test cards
* Simulated usage generation
* Multiple user accounts
* Role testing

---

# Release Requirements

No release may occur if:

* Billing tests fail
* Permission tests fail
* E2E tests fail
* Critical path tests fail
