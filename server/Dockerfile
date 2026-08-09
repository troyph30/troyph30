# For hosts that prefer a container (Fly.io, Railway, Cloud Run, a VPS).
FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY index.js ./
ENV PORT=8090
EXPOSE 8090
USER node
CMD ["node", "index.js"]
