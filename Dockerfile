FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig*.json ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY palette-addon/palette-addon.css /usr/share/nginx/html/assets/xcafinet-palette-addon-20261207.css
COPY palette-addon/palette-addon.js /usr/share/nginx/html/assets/xcafinet-palette-addon-20261207.js
RUN chmod 644 /usr/share/nginx/html/assets/xcafinet-palette-addon-20261207.css \
        /usr/share/nginx/html/assets/xcafinet-palette-addon-20261207.js \
        /usr/share/nginx/html/fonts/*.woff2 \
    && grep -Fq '<script type="module"' /usr/share/nginx/html/index.html \
    && sed -i 's|<script type="module"|<link rel="stylesheet" crossorigin href="/assets/xcafinet-palette-addon-20261207.css"><script src="/assets/xcafinet-palette-addon-20261207.js"></script><script type="module"|' /usr/share/nginx/html/index.html \
    && grep -Fq '/assets/xcafinet-palette-addon-20261207.js' /usr/share/nginx/html/index.html \
    && test -s /usr/share/nginx/html/fonts/IRANSansWeb.woff2
EXPOSE 80
