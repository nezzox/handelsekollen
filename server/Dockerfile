FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server/package*.json ./server/
RUN npm ci --prefix server --omit=dev --ignore-scripts
COPY server/*.mjs ./server/
COPY scripts ./scripts
COPY lib ./lib
RUN mkdir /data && chown node:node /data
USER node
ENV STORAGE_DIR=/data PORT=8080
EXPOSE 8080
CMD ["node","server/index.mjs"]
