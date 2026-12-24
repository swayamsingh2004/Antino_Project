# AI log

Real mistakes the AI (Claude Code) made in this project, and how we caught them.

## Stage 1

- **Startup errors were ignored.** The AI wrote `app.listen(port, () => console.log('running'))`.
  In Express 5 that callback also receives errors, so the app would have said it was running
  even when the port was taken. Caught when the TypeScript check failed on the same call in a
  test. Fixed in `server/index.ts` by throwing the error.

## Stage 3

- **A button was cut off.** On the employee list, the AI made the page too narrow for the
  table, so HR's "Deactivate" button was cut off in a 1280px-wide window. All tests passed,
  because they do not look at the screen. Caught by checking screenshots of the running app.
  Fixed by widening the page in `client/src/styles.css`.

## Stage 4

- **Resume screening missed a clear match.** One resume says "Write end-to-end tests with
  Playwright", but the LLM marked "Experience writing automated tests" as not supported. The
  unit tests passed, because they use a fake LLM. Caught by reading the live results against the
  resumes. Repeating the request gave different answers, and the LLM's reasoning showed it had
  skipped requirements ("Others not supported"). Fixed in `server/ai/resumes.ts` by making it
  check one requirement at a time and find a quote before deciding, and by allowing more
  reasoning. The same resume was then correct 5 times out of 5.

## Stage 5

- **Bad input could crash a request.** The AI's error handling missed cases it did not expect:
  an invisible "null" character in a text field, an oversized request and a broken web address
  all gave a 500 "Something went wrong". Caught by sending about 35 kinds of bad input to every
  route. Tests were added first, then `server/app.ts` was fixed to answer with a clear message.
- **The fix for that gave wrong messages elsewhere.** A missing month then said "The request must be a
  JSON object". The tests passed, because they checked only the status code. Caught by running the
  same bad input again and reading every answer. Fixed, and the tests now check the message too.
