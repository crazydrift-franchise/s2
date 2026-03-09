FROM node:20-slim
WORKDIR /app

# Copy ALL files first (including index.html, src/, server/)
COPY . .

# Install ALL dependencies (including vite/typescript for build)
RUN npm install

# Build frontend
RUN npm run build

# Create data directory
RUN mkdir -p /app/data

ENV PORT=3000
ENV NODE_ENV=production
ENV DATA_DIR=/app/data

EXPOSE 3000

CMD ["node", "server/index.cjs"]
