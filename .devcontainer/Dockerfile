FROM mcr.microsoft.com/devcontainers/typescript-node:latest

# devcontainer.json's features are installed before its onCreateCommand, so their downloads get the TLS settings here
COPY tls.sh /root/
RUN tr -d '\r' < /root/tls.sh | bash || true
ARG NODE_OPTIONS=--tls-cipher-list=TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256:TLS_AES_128_GCM_SHA256:HIGH:!kDHE:!aNULL:!PSK:!SRP:!CAMELLIA
