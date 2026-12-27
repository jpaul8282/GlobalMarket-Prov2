import { createServer } from "./app.mjs";

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "0.0.0.0";

const server = createServer({
  stripeSecretKey: process.env.STRIPE_SECRET_KEY,
  serviceToken: process.env.SERVICE_API_TOKEN,
  stripeApiBase: process.env.STRIPE_API_BASE ?? "https://api.stripe.com",
  log: (event, fields) => console.log(JSON.stringify({ event, ...fields, t: new Date().toISOString() })),
});

server.listen(port, host, () => console.log(`Stripe service listening on ${host}:${port}`));
