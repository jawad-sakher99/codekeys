# CodeKeys web: build the React app, then serve it with nginx, which also proxies /api to the API
# (same origin for the browser, so the httpOnly login cookie stays first-party).
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# the browser always calls /api on its own origin
RUN VITE_API_URL=/api npm run build

# unprivileged image: nginx runs as a non-root user and listens on 8080
FROM nginxinc/nginx-unprivileged:1.31-alpine
# templates/*.template get ${API_UPSTREAM} filled in from the environment at start
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV API_UPSTREAM=http://api:8000
EXPOSE 8080
