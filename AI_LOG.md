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
