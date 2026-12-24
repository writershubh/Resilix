FROM node:22-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers RESILIX_CONTAINER=1
COPY package*.json ./
RUN npm ci && npx playwright install --with-deps --only-shell chromium && chmod -R a+rX /opt/browsers
COPY src/ src/
COPY public/ public/
COPY schemas/ schemas/
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
