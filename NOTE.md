# One-page note

## Decisions where the brief was unclear

- **No files were attached.** HR asked me to create them, so everything in `/data` is my own sample
  data and can be swapped.
- **Mid-year joiners.** Casual: joining by the 15th earns that month's day. Sick: 8 days shared by the
  months left, including the joining month, rounded to the nearest half.
- **Available balance** is the days credited by the leave's start date, minus everything pending or
  approved that year. Booking December first can block an earlier month, but nobody can overspend.
- **"Own team"** means direct reports only.
- **Nobody approves their own leave.** HR's leave goes to HR's manager, and HR approves for managers
  who have no manager.
- **Leave is in full days,** cannot cross two calendar years, and can be entered afterwards within the
  same year, because sick leave often is.

The README has the full list.

## AI tools I used

- **Claude Code** wrote most of the code, tests, sample files and documents, in five stages. I set the
  rules and the stages, decided the unclear points, and reviewed each stage before committing it.
- **`openai/gpt-oss-120b` on Groq** is the LLM inside the app. It is used only for the policy assistant
  and resume screening. Everything else is plain rules.

## Two things the AI got wrong

1. **Resume screening missed a clear match.** A resume said "Write end-to-end tests with Playwright",
   but the LLM sometimes marked automated testing as not supported. All automated tests passed, because
   they use a fake LLM. It was caught by comparing live results with the resumes. The LLM now has to find
   a quote before it decides, and the same resume was then correct 5 times out of 5.
2. **Bad input crashed requests.** The generated error handling missed an invisible "null" character, an
   oversized request and a broken web address, which all gave "Something went wrong". It was caught by
   sending about 35 kinds of bad input to every route. Tests came first, then the fix.

`AI_LOG.md` lists the others.

## With one more week

- Password reset, and a forced change of the first password.
- A limit on login attempts.
- A history of who changed what, for employee records and attendance.
- A screen for HR to manage the holiday list.
- Saved resume screening results, and more real questions to test the assistant with.
- Automated browser tests, since one layout bug was found only by looking at the screen.
