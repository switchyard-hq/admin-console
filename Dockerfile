# The admin console image: the static build served by unprivileged nginx.
# docker build -t admin-console .

FROM node:26-alpine AS build
WORKDIR /console
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . ./
RUN npm run build

FROM nginx:1.31-alpine-slim AS run
# Take the base image's security fixes that have not reached the tag yet.
RUN apk upgrade --no-cache
COPY nginx/console.conf /etc/nginx/console.conf
COPY --from=build /console/dist /usr/share/nginx/html/console
USER nginx
EXPOSE 8081
ENTRYPOINT ["nginx", "-g", "daemon off;", "-c", "/etc/nginx/console.conf"]
