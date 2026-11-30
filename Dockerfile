FROM node:26-alpine
WORKDIR /app
COPY package.json server.js ./
COPY server ./server
COPY public ./public
RUN mkdir -p /app/data
EXPOSE 3000
CMD ["node", "server.js"]
