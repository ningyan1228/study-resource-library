FROM node:20-alpine
WORKDIR /app
COPY analytics-server.js ./server.js
COPY baidu-survey.js ./baidu-survey.js
COPY resource-requests.js ./resource-requests.js
COPY study-checkins.js ./study-checkins.js
COPY update-batches.js ./update-batches.js
COPY resource-title.js ./resource-title.js
COPY study-room-presence.js ./study-room-presence.js
COPY study-room-community.js ./study-room-community.js
COPY category-ownership-core.js category-ownership-store.js category-auto-rules.js civil-resource-rules.js category-editor-auth.js category-editor.js category-manager.html ./
COPY admin-dashboard.css ./admin-dashboard.css
RUN mkdir -p /app/data
EXPOSE 3000
CMD ["node", "server.js"]
