# Production image for the Stripe payout service. No dependencies to install.
FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY src ./src

ENV NODE_ENV=production \
    PORT=4000 \
    HOST=0.0.0.0

EXPOSE 4000
USER node
CMD ["node", "src/index.mjs"]
