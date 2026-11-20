# Stage 1: Build React application
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY patches ./patches

RUN npm install

COPY . .

# Backend URL baked into the bundle (.env is excluded by .dockerignore)
ARG REACT_APP_API_BASE_URL=https://202-53-72-149.sslip.io
ENV REACT_APP_API_BASE_URL=$REACT_APP_API_BASE_URL

RUN npm run build


# Stage 2: Serve with Nginx
FROM nginx:alpine

RUN apk add --no-cache openssl

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

COPY --from=builder /app/build /usr/share/nginx/html

EXPOSE 80 443 8080

CMD ["/docker-entrypoint.sh"]
