# Same image as the VPS (backend-vps/vps/pocketbase/pocketbase/Dockerfile):
# PocketBase pinned and checked against its sha256 from the release's checksums.txt.
FROM alpine:3.22

ARG PB_VERSION
ARG PB_SHA256

RUN apk add --no-cache ca-certificates unzip

ADD https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip /tmp/pb.zip
RUN echo "${PB_SHA256}  /tmp/pb.zip" | sha256sum -c - \
 && unzip /tmp/pb.zip -d /pb/ \
 && rm /tmp/pb.zip

EXPOSE 8090
