FROM node:18-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
RUN mkdir -p /app/reports /app/logs && chown -R node:node /app

ENV NODE_ENV=production
EXPOSE 3000

USER node
CMD ["npm", "start"]
