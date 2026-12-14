# Node 24 is the active LTS (supported until April 2028)

# - Builder -
FROM node:24-alpine AS builder

WORKDIR /app

# Install exactly what the lockfile pins
COPY package*.json ./
RUN npm ci

COPY . .

# Inlined into the bundle at build time
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

RUN npm run build

# - Runner -
FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["npm", "run", "start"]
