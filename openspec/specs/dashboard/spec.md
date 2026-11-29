# dashboard Specification

## Purpose
The Dashboard, the home page every signed-in user lands on: each user's own work and numbers,
shown as widgets filtered by their permissions. Showing or hiding a widget is UX only; the API
checks every call and returns only data the user may see.

## Requirements

### Requirement: Dashboard for every user
The Dashboard SHALL be open to every signed-in user, need no permission, and greet the user by
the time of day in the bank's time zone (Good morning from 05:00, Good afternoon from 12:00, Good
evening from 18:00) and their name, with their role. A user whose permissions show no widget SHALL see a short note that there is
nothing for them here yet.

#### Scenario: Greeting
- **GIVEN** Rina Aquino, approver, at 09:00 Manila time
- **WHEN** she opens the Dashboard
- **THEN** it says "Good morning, Rina Aquino" and shows her role

#### Scenario: Nothing to show
- **GIVEN** a user who can only view the permission catalogue
- **WHEN** they open the Dashboard
- **THEN** they see the note that there is nothing for them here yet, and no widget loads

### Requirement: Work waiting
The Dashboard SHALL show one card per step the user can act on, each with the number of cases
waiting and a link to that step's list. A step the user cannot act on SHALL have no card; a step
with nothing waiting SHALL say so.

#### Scenario: Approver
- **GIVEN** Rina with one case awaiting approval within her limit
- **WHEN** she opens the Dashboard
- **THEN** she sees "Approvals within your limit" with 1, linking to Approvals, and no offers or booking cards

#### Scenario: Checker
- **GIVEN** Lara with one booking to check and none failed
- **WHEN** she opens the Dashboard
- **THEN** she sees bookings with 1 linking to Booking, and failed bookings saying nothing is waiting

### Requirement: Work steps
The steps the user acts on SHALL be: offers to resend for e-signature, whose automatic send failed
(`application.create`); referrals to review (`terms.recommend`); approvals within your limit
(`application.approve`); bookings to request or check (`booking.create` or `booking.check`); and
failed bookings (`booking.check`).

#### Scenario: Loan officer steps
- **GIVEN** Paolo, with `application.create` and `terms.recommend`
- **WHEN** he opens the Dashboard
- **THEN** he sees the offers, referrals and with-an-approver cards, and no approvals or booking cards

### Requirement: Waiting on others
Beside their own steps the Dashboard SHALL show cases waiting on someone else, from the
application list: with an approver, the cases the user recommended that await a decision
(`terms.recommend`); above your limit, cases awaiting approval over the approver's authority, and
coming up, referred cases still waiting for a recommendation (both `application.approve`).

#### Scenario: Approver steps
- **GIVEN** Joel's ₱120,000 counter-offer awaiting approval and another referred case not yet recommended
- **WHEN** Ben (₱100,000 limit) opens the Dashboard
- **THEN** "Above your limit" shows 1 and "Coming up" shows 1; for Rina (₱1,000,000) "Above your limit" says nothing is waiting

#### Scenario: With an approver
- **GIVEN** Paolo's counter-offer for Joel awaiting Rina's decision, and another officer's recommendation awaiting approval
- **WHEN** Paolo opens the Dashboard
- **THEN** "With an approver" shows 1, linking to Applications

### Requirement: Loan operations progress
For loan operations makers the Dashboard SHALL also show the bookings the user requested that
await the checker's release (`booking.create`), from the application list. Disbursed loans are not
repeated here: the Pipeline shows them.

#### Scenario: Operations steps
- **GIVEN** a booking Marco requested awaiting release, and one another maker requested
- **WHEN** Marco opens the Dashboard
- **THEN** "With the checker" shows 1, linking to Booking

### Requirement: Origination at a glance
For users with `reports.view` the Dashboard SHALL show, for the last 30 days, the applications
submitted, the approval rate, the straight-through rate, the booked value, and how many are still
in review or were declined, each count, rate and amount with its change against the 30 days before
(percent for counts and amounts, New when there were none before, points for rates),,
linking to Reports ›
Origination funnel.

#### Scenario: Funnel numbers
- **GIVEN** F1 and F2 in the last 30 days and Rina with `reports.view`
- **WHEN** she opens the Dashboard
- **THEN** she sees 3 submitted, 67% approved, 50% straight through, ₱150,000 booked, 0 still in review and 1 declined

#### Scenario: Growth against the previous 30 days
- **GIVEN** 3 submitted, 67% approved and ₱150,000 booked in the last 30 days, and 2, 50% and ₱100,000 in the 30 days before
- **WHEN** Rina opens the Dashboard
- **THEN** submitted shows +50%, approved +17 pts and booked +50%

### Requirement: Daily trend
For users with `reports.view` the Dashboard SHALL show, in a card of its own, a chart of the
applications submitted each day of a month and how many of them are booked now: the current month
(bank's calendar) by default, any of the last twelve months from a month picker.

#### Scenario: Daily chart card
- **GIVEN** Rina, with `reports.view`
- **WHEN** she opens the Dashboard
- **THEN** a separate "Applications per day" card shows this month's daily chart, and the Origination card shows only numbers

#### Scenario: Choosing a month
- **GIVEN** Rina on the Dashboard
- **WHEN** she picks the previous month
- **THEN** the chart shows every day of that month

### Requirement: Audit trail status
For users with `audit.view` the Dashboard SHALL show whether the audit hash chain is intact, how
many events it holds and when the last one was, and the four newest events (who, what, which
record, how long ago), linking to the audit log; a broken chain SHALL be shown as broken with where
it breaks.

#### Scenario: Intact chain
- **GIVEN** Leo with `audit.view` and an intact chain of 25 events
- **WHEN** he opens the Dashboard
- **THEN** he sees the chain is intact with 25 events

#### Scenario: Latest activity
- **GIVEN** Lara released Joel's booking two minutes ago
- **WHEN** Leo opens the Dashboard
- **THEN** the audit widget lists the four newest events, the first "Lara Gomez", the action, Joel's reference and "2 minutes ago", and says the last event was 2 minutes ago

### Requirement: Users and roles at a glance
For users with `users.view` the Dashboard SHALL show how many users are active and inactive and how
many active users hold each role, linking to Configuration › Users and roles.

#### Scenario: Staff by role
- **GIVEN** the seven seeded staff active and one former user inactive
- **WHEN** Leo opens the Dashboard
- **THEN** he sees 7 active users, 1 inactive, and 2 approvers among the counts per role

### Requirement: Simulated services status
For users with `simulators.manage` the Dashboard SHALL show each simulated service with its mode
(working, outage or timeout) and whether all are working or how many simulate a failure, linking
to Configuration › Simulated services.

#### Scenario: Bureau outage
- **GIVEN** the credit bureau switched to outage and the other services working
- **WHEN** Leo opens the Dashboard
- **THEN** he sees "1 service simulating a failure" and the bureau marked Outage

### Requirement: Pipeline
For users with `application.view` the Dashboard SHALL show the applications submitted in a month
(bank's calendar; the current month by default, the last twelve from a month picker): how many,
the amount requested, and where they are now, as a bar split by stage and as counts (in review,
approved to sign, signed, in booking with how many failed, disbursed, declined), linking to the
applications list.

#### Scenario: Officer's pipeline
- **GIVEN** Joel's ₱200,000 application submitted this month and now signed
- **WHEN** Paolo opens the Dashboard
- **THEN** the pipeline shows 1 signed, 0 in review, a bar that is all Signed, and "1 submitted in November 2026 · ₱200,000 requested"; picking October, when nothing was submitted, shows 0 in every stage and no bar

### Requirement: Submissions trend
For users with `application.view` but not `reports.view` the Dashboard SHALL chart, for each day
of a month (current by default, the last twelve from a month picker), the applications submitted
that day and how many of them are booked now, in the same card and chart as the daily trend.
Users with `reports.view` get the Origination chart instead.

#### Scenario: Officer's trend
- **GIVEN** Paolo, with `application.view` and not `reports.view`, and Rina, with both
- **WHEN** each opens the Dashboard
- **THEN** Paolo sees this month's "Applications per day" chart from the list, and Rina sees the funnel's daily card and not this one

### Requirement: Outage resilience
For users with `reports.view` the Dashboard SHALL show, for a month (current by default, the last
twelve from a month picker), how many decisions were made while a service was down and how many of
them went to a person or were declined, how many each service affected, and the booking and
e-signature failures with how many cases went through on retry, linking to the audit log.

#### Scenario: Outages handled
- **GIVEN** this month 4 decisions made while the bureau or core was down, all referred, and 4 booking failures on 3 cases, all later booked
- **WHEN** Diane opens the Dashboard
- **THEN** the outage card shows 4 decisions, 4 sent to a person, 0 declined, and "4 failures, 3 of 3 cases went through on retry" for core booking

### Requirement: Recent applications
For users with `application.view` the Dashboard SHALL list the five newest applications with
reference, applicant, amount (the approved terms when approved) and status, each linking to the
case.

#### Scenario: Newest first
- **GIVEN** Joel's application approved at ₱120,000 is the newest
- **WHEN** Paolo opens the Dashboard
- **THEN** the first row is Joel's reference, ₱120,000 and its status, linking to his case

### Requirement: Widgets load on their own
Each widget SHALL load independently: one that fails SHALL show its own error with Try again, and
the other widgets SHALL still show.

#### Scenario: Funnel unavailable
- **GIVEN** the funnel request fails
- **WHEN** Rina opens the Dashboard
- **THEN** the origination widget shows an error with Try again and her work cards still show
