# repayment-schedule Specification

## Purpose
The repayment schedule of a booked loan: the monthly instalments core sets for the loan account,
read live from core when shown, reconciled with the terms the borrower signed. Lending keeps no
copy.

## Requirements

### Requirement: Schedule from core
For a booked loan, the schedule SHALL come from core for the loan's core account each time it is
shown: one instalment per month of the tenor with its number, due date, payment, principal,
interest and the principal balance left after it. Lending SHALL not store the schedule.

#### Scenario: F1 schedule
- **GIVEN** Maria's signed ₱150,000 / 24-month loan at 1.20% a month, booked on 28 November 2026
- **WHEN** her schedule is read
- **THEN** it has 24 instalments of ₱8,050.00 (₱6,250.00 principal, ₱1,800.00 interest), the first due 28 December 2026 and the last 28 November 2028 with ₱0.00 principal left

### Requirement: Reconciled with the signed terms
Every instalment's payment SHALL equal the signed monthly payment; the payments SHALL add up to
the signed total repayable, the principal to the loan amount and the interest to the signed total
interest. Rounding SHALL go into the last instalment's principal and interest, never its payment.
Lending SHALL check these totals on each read and say whether the schedule reconciles.

#### Scenario: F2 rounding in the last instalment
- **GIVEN** Joel's signed ₱120,000 / 36-month counter-offer at 1.60% (₱5,253.33 a month, ₱189,119.88 total, ₱69,119.88 interest)
- **WHEN** his schedule is read
- **THEN** all 36 payments are ₱5,253.33; instalments 1–35 are ₱3,333.33 principal and ₱1,920.00 interest, instalment 36 is ₱3,333.45 principal and ₱1,919.88 interest, and the schedule reconciles

#### Scenario: A schedule that does not add up is flagged
- **GIVEN** core returns a schedule whose interest adds up to more than the signed total interest
- **WHEN** it is read
- **THEN** it is shown as core sent it and marked as not reconciling

### Requirement: Due dates
The first instalment SHALL fall due one month after the booking day, and each next one a month
later on the same day of the month; when that day does not exist in a month, the instalment SHALL
fall due on that month's last day. Weekends and holidays are not moved.

#### Scenario: Booked on the 31st
- **GIVEN** a 3-month loan booked on 31 January 2027
- **WHEN** core builds its schedule
- **THEN** the instalments fall due on 28 February, 31 March and 30 April 2027

### Requirement: Schedule API
`GET /applications/:id/schedule` (`application.view`) SHALL return the caller's bank's booked loan
schedule: the instalments, the totals (payment, principal, interest), whether it reconciles, the
core account and when it was read. Before booking it SHALL answer 409 `not_booked`; when core does
not answer, 503 `core_unavailable`; without `application.view`, 403.

#### Scenario: Before and after booking
- **GIVEN** Maria's signed application
- **WHEN** its schedule is requested before booking, and again after Lara books it
- **THEN** the first answer is 409 `not_booked`, the second has 24 instalments and reconciles

#### Scenario: Core unavailable
- **GIVEN** Maria's booked loan and core booking switched to Outage
- **WHEN** her schedule is requested
- **THEN** the answer is 503 `core_unavailable`, and once core is back the same 24 instalments come back

#### Scenario: Core timeout then retry
- **GIVEN** core opened Maria's account but the answer timed out, so the booking failed
- **WHEN** Lara retries the booking and the schedule is read
- **THEN** there is one schedule of 24 instalments, due from the first booking day

### Requirement: Repayment schedule tab
A booked application's page SHALL show a Repayment schedule tab that loads the schedule when
opened: where it came from, whether it reconciles with the signed terms, every instalment and the
totals; when core is unavailable it SHALL say so and offer to try again. Applications not yet
booked SHALL not show the tab.

#### Scenario: Lara opens the schedule
- **GIVEN** Maria's booked loan
- **WHEN** Lara opens the Repayment schedule tab
- **THEN** she sees 24 instalments of ₱8,050.00, totals ₱193,200.00 = ₱150,000.00 principal + ₱43,200.00 interest, and that the schedule reconciles with the signed terms

#### Scenario: No tab before booking
- **GIVEN** Maria's signed application, not yet booked
- **WHEN** the page loads
- **THEN** there is no Repayment schedule tab

#### Scenario: Core unavailable on the page
- **GIVEN** Maria's booked loan while core is unavailable
- **WHEN** Lara opens the Repayment schedule tab
- **THEN** it says core banking is unavailable and offers Try again, which loads the schedule once core answers
