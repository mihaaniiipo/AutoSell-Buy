FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV PYTHON=/usr/bin/python3

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

RUN mkdir -p /app/data && chown -R node:node /app
USER node

CMD ["npm", "start"]
