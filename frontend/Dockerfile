# Stage 1: Build React application
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY patches ./patches

RUN npm install

COPY . .

# Optional fixed backend URL baked into the bundle (.env is excluded by .dockerignore).
# Empty = the app finds the backend from the page address (see src/config.js).
ARG REACT_APP_API_BASE_URL=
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
