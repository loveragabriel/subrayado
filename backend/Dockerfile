# Node 24 is the active LTS (supported until April 2028); keep builder and
# runner on the same image so Prisma's engines match at runtime.

# - Builder -
FROM node:24-alpine AS builder

WORKDIR /app

# Install exactly what the lockfile pins
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci

COPY . .

RUN npx prisma generate
RUN npm run build

# - Runner -
FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/dist ./dist
# Includes the prisma CLI, needed by "migrate deploy" at startup
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/prisma ./prisma

EXPOSE 3000

CMD ["sh", "-c", "npx prisma migrate deploy && npm run start:prod"]
