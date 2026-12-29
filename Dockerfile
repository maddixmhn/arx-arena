FROM node:24-alpine
WORKDIR /app
COPY . .
ENV HOST=0.0.0.0
EXPOSE 4600
USER node
CMD ["node", "server.mjs"]
