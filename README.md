# Northwind Labs HRMS

An HR portal for a fictional 40-person company: employees, attendance, leave and a dashboard,
plus two AI features (a policy assistant and resume screening).

**Live site:** https://northwind-hrms.onrender.com (on a free plan: if it has been idle, the first visit
takes about a minute). Use the [demo logins](#demo-logins) below.

**Stack:** Node, Express, TypeScript, PostgreSQL, React. One Docker image serves everything.

## Run it

You need Docker (Docker Desktop on Mac and Windows). The commands are the same everywhere:

```
git clone https://github.com/swayamsingh2004/Antino_Project.git
cd Antino_Project
docker compose up --build
```

Then open http://localhost:3000. The first start creates the tables and loads the sample data.
Data is kept across restarts. No `.env` file is needed; `.env.example` lists the optional
settings. The AI pages need a key, see [Which parts use an LLM](#which-parts-use-an-llm).

## Demo logins

The password for every seeded account is `Northwind@123`. It is a demo password for fictional
accounts, not a secret.

| Role | Email | Good for checking |
|---|---|---|
| HR admin | ananya.rao@northwindlabs.example | Everything |
| Manager | vikram.menon@northwindlabs.example | Engineering team, approvals |
| Manager | meera.iyer@northwindlabs.example | A manager who reports to another manager |
| Employee | arjun.nair@northwindlabs.example | Reports to Vikram |
| Employee | rahul.deshpande@northwindlabs.example | Joined 15 July 2026: 6 casual, 4 sick by December |
| Employee | tanvi.shah@northwindlabs.example | Joined 16 September 2026: 3 casual, 2.5 sick by December |

## Quick checks

- **Holiday weekend:** as Arjun, apply for sick leave from 22 to 27 January 2027. It counts 3 days:
  the weekend and Republic Day (Tuesday 26 January) are skipped.
- **Balance in January:** only 1 casual day is credited by January, so a request for 2 casual days
  that month is correctly refused. Sick leave has all 8 days.
- **Another employee's record:** as Arjun, open `/api/employees/1`. The server answers 403.
- **Unanswerable question:** ask the policy assistant about maternity leave. It says "I don't know".

## Tests

```
docker compose run --rm --build app npm test
```

Tests cover access, the leave rules, simultaneous requests, input validation and the AI checks
(with a fake LLM, so no key is needed). They use a separate database, `hrms_test`, which is
recreated on every run.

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
- Employees can edit their own phone and address. Email is the login, so only HR changes it.
- Someone who still manages a team cannot be changed to the employee role until the team
  has another manager.
- HR can reactivate a deactivated account, to undo a mistake.
- A joining date cannot be moved past leave or attendance the person already has.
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
- Next year's leave can be requested once that year's holidays are loaded. A request for a
  year with no holiday list is refused.
- Employees can cancel approved leave up to the day before it starts. From the start date
  only HR can cancel it, and all its days return to the balance.
- Only pending requests can be approved or rejected. To undo an approval, cancel the leave.

**Attendance**
- Weekends and holidays are labelled but can still be marked. Future dates and dates before
  joining cannot.
- Approved leave is labelled "On leave" and does not create an attendance mark. If someone
  is marked on a leave day, the dashboard counts the mark.
- A manager's dashboard counts their direct reports, not the manager.

**Setup**
- Without `JWT_SECRET` the app creates a random one at startup, so logins reset on restart.
  Saved data is not affected.

**AI**
- Resume screening results are shown but not saved. Screening again asks the LLM again.
- The assistant answers from the leave policy PDF only, so other HR topics get "I don't know".

## Which parts use an LLM

| Part | LLM | Plain rules |
|---|---|---|
| Policy assistant | Finds the section and writes the answer | Split the PDF into sections; check the quote is in the named section, otherwise reply "I don't know" |
| Resume screening | Judges each requirement and picks a quote | Read the PDFs; check the quote is in the resume, otherwise mark it not supported |
| Leave, attendance, employees, dashboard, access | Not used | Everything |

The pages that use an LLM are marked (AI) in the menu.

**Turn it on:** copy `.env.example` to `.env`, set `GROQ_API_KEY` (free from
https://console.groq.com), and run `docker compose up --build` again. Without a key the app runs
and the AI pages say they are disabled.

**Model:** `openai/gpt-oss-120b` on Groq, chosen on 24 December 2026 because Groq lists it as a
production model and it supports strict JSON output. `AI_MODEL` and `AI_BASE_URL` change it.

**Try the assistant:** `docker compose exec app npm run ask-policy` asks the real LLM 10
questions, 3 of them unanswerable, and prints the result of each.

**Known limits**
- The quote check proves that a quote is real, not that the LLM understood it. The quote is always
  shown so a person can judge.
- Questions and resumes are sent as data, apart from the instructions, and the LLM is told to
  ignore orders inside them. One sample resume contains such an order. This lowers the risk but
  cannot remove it.
- Policy text, questions and resume text are sent to Groq.
- Groq's free plan allows about 10 requests a minute. The app waits and retries, then asks the
  user to try again.

## How the leave rules work

- `server/leaveRules.ts` holds the calculations as pure functions. Credits are worked out
  from the joining date when needed, so there is no monthly job.
- `server/leaveService.ts` saves changes. Applying locks the employee row, then checks the
  balance and inserts in one transaction, so two simultaneous requests cannot overspend.
- Only pending and approved requests count as booked, so rejecting or cancelling returns
  the days.
- PostgreSQL itself refuses overlapping requests (`leave_no_overlap` in the migration).

Leave, attendance, employees and the dashboard are all plain rules. No LLM is involved.

## Put it online (Render)

`render.yaml` describes the app and its database, so there is little to set up.

1. Push this repo to GitHub.
2. On https://dashboard.render.com choose **New**, then **Blueprint**, and connect the repo.
3. Paste your key when Render asks for `GROQ_API_KEY`. It is stored by Render, not in the repo.
4. Apply, wait for the first deploy, and open the service's `onrender.com` address.

On Render's free plan (checked 24 December 2026) the app sleeps after 15 minutes without visitors,
and the next visit takes about a minute. The free database expires after 30 days.

## Where things are

| Path | Contents |
|---|---|
| `server/` | Express app. `routes/` handles requests, `leaveRules.ts` has the leave calculations, `ai/` has the LLM code |
| `server/migrations/` | Database tables |
| `client/src/` | React screens |
| `tests/` | Automated tests |
| `data/` | Sample files loaded at the first start |
| `NOTE.md` | One-page note |
| `AI_LOG.md` | Mistakes the AI made, and how they were caught |
