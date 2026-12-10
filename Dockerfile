# Builds the Eleventy site, then serves the static output with Caddy, with the Apply form's
# sender (server/apply.mjs, plain Node, no packages) beside it. Used by Railway.
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx @11ty/eleventy

FROM node:22-alpine
COPY --from=caddy:2-alpine /usr/bin/caddy /usr/bin/caddy
COPY --from=build /app/_site /srv
COPY server /app/server
COPY Caddyfile /etc/caddy/Caddyfile
EXPOSE 8080
# The sender restarts itself if it ever stops; Caddy keeps the site up either way.
CMD ["sh", "-c", "(while true; do node /app/server/apply.mjs; sleep 2; done) & exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile"]
