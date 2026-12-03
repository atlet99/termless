# Forward proxy that is the only way out of user containers
FROM alpine:3.22
RUN apk add --no-cache squid
COPY squid.conf /etc/squid/squid.conf
COPY allowlist.txt policy-open.conf policy-allowlist.conf /etc/squid/
ENV EGRESS_POLICY=open
USER squid
EXPOSE 3128
# An unknown policy stops the proxy: nothing gets out by a typing mistake
CMD ["sh", "-c", "cp \"/etc/squid/policy-$EGRESS_POLICY.conf\" /tmp/policy.conf && exec squid --foreground -f /etc/squid/squid.conf"]
