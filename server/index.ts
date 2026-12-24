import { app } from './app.ts';
import { migrate } from './migrate.ts';
import { seed } from './seed.ts';

await migrate();
await seed();

if (!process.env.JWT_SECRET) {
  console.log('JWT_SECRET is not set: using a random one, so logins reset on restart');
}
const port = Number(process.env.PORT) || 3000;
app.listen(port, (error) => {
  if (error) throw error; // for example, the port is already in use
  console.log(`HRMS is running on http://localhost:${port}`);
});
