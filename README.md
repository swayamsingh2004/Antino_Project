# Northwind Labs HRMS

An HR portal for a fictional 40-person company: employees, attendance, leave and a
dashboard, with two AI features. Built in stages; this README grows with each stage.

## Run it

You need Docker. From this folder:

```
docker compose up --build
```

Then open http://localhost:3000. The first start creates the tables and loads the sample
data. Data is kept across restarts. No `.env` file is needed; `.env.example` lists the
optional settings.

## Demo logins

The password for every seeded account is `Northwind@123`. It is a demo password for
fictional accounts, not a secret.

| Role | Email |
|---|---|
| HR admin | ananya.rao@northwindlabs.example |
| Manager (Engineering) | vikram.menon@northwindlabs.example |
| Employee (Engineering) | arjun.nair@northwindlabs.example |

## Tests

```
docker compose run --rm --build app npm test
```

Tests use a separate database, `hrms_test`, which is recreated on every run.

## Sample data

The brief mentions attached files, but none were supplied and HR asked me to create them.
**Everything in `/data` is my own sample data. All people and companies are fictional.**

| File | Contents |
|---|---|
| `employees.csv` | 40 people: 1 HR admin, 5 managers, 34 employees |
| `holidays.csv` | Fixed-date holidays for 2026 and 2027 |
| `leave-policy.pdf` | Numbered leave policy |
| `job-description.pdf`, `resumes/` | 1 job description and 5 resumes |

To use other files, keep the same file names and CSV headers, then reset the database:
`docker compose down -v` (this deletes all saved data), then `docker compose up --build`.
`npm run make-pdfs` recreates the sample PDFs.

## Decisions where the brief was unclear

**Access**
- A manager's team means direct reports only, not the reports of their reports.
- Managers can view their team's attendance but not change it.
- Nobody approves their own leave, and there is one HR admin, so the HR admin reports to a
  manager who approves it. HR approves leave for managers who have no manager.
- If a manager is deactivated, HR handles their team's approvals.
- The last active HR admin cannot be deactivated or demoted.
- HR sets a new employee's password when adding them. There is no reset screen.
- All logged-in users can use the policy assistant. Only HR can screen resumes.

**Leave**
- Joiners, casual: joining on or before the 15th earns that month's day; otherwise credits
  start next month.
- Joiners, sick: 8 x months left including the joining month / 12, rounded to the nearest
  0.5, credited on the joining date.
- Leave is in full days only, so a pro-rated half day is shown but cannot be used.
- Available = days credited by the leave start date, minus all pending and approved days of
  that type in that year. Known trade-off: booking late-year leave first can block an
  earlier request. The rule is simple and never lets anyone overspend.
- In January only 1 casual day has been credited, so a 2-day casual request is refused.
- Past dates in the current calendar year are allowed, because sick leave is often reported
  afterwards. An approver still has to accept it.
- A request for a year with no holiday list is refused.

**Attendance**
- Weekends and holidays are labelled but can still be marked. Future dates and dates before
  joining cannot.

**Setup**
- Without `JWT_SECRET` the app creates a random one at startup, so logins reset on restart.
  Saved data is not affected.

Rules for leave, attendance and employee editing are agreed here and built in later stages.
