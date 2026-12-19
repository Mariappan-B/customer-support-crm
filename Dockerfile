FROM node:24-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY prisma ./prisma
RUN npm ci && npm run db:generate
COPY src ./src
RUN npm run build

CMD ["npm", "run", "start:production"]
