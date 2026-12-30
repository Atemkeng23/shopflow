FROM nginxinc/nginx-unprivileged:1.30-alpine

# The non-root image listens on 8080 without extra privileges; the VM keeps using port 80.
ENV NGINX_PORT=8080

COPY public/ /usr/share/nginx/html/
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:${NGINX_PORT}/"
