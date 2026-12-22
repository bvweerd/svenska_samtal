FROM node:26-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
ENV NODE_ENV=production
EXPOSE 8091
USER node
CMD ["node", "server.js"]
