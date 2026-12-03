# Forward proxy that is the only way out of user containers
FROM alpine:3.24
RUN apk add --no-cache squid
COPY squid.conf /etc/squid/squid.conf
COPY allowlist.txt /etc/squid/allowlist.txt
USER squid
EXPOSE 3128
CMD ["squid", "--foreground", "-f", "/etc/squid/squid.conf"]
