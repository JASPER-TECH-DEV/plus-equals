// A throwaway server on PGlite for trying the app against: npm run serve:test
import { setup } from './helpers.ts';

const env = await setup();
const port = Number(process.env.PORT ?? 8799);
await env.app.listen({ host: '127.0.0.1', port });
console.log(`listening on http://127.0.0.1:${port}`);
