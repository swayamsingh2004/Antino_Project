# AI log

Real mistakes the AI (Claude Code) made in this project, and how we caught them.

## Stage 1

- **Startup errors were ignored.** The AI wrote `app.listen(port, () => console.log('running'))`.
  In Express 5 that callback also receives errors, so the app would have said it was running
  even when the port was taken. Caught when the TypeScript check failed on the same call in a
  test. Fixed in `server/index.ts` by throwing the error.
