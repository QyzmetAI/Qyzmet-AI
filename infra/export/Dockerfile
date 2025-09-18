# syntax=docker/dockerfile:1.6
FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        locales \
        tzdata \
        libreoffice \
        libreoffice-help-ru \
        libreoffice-l10n-ru \
        language-pack-ru \
        language-pack-kk \
        ghostscript \
        fontconfig \
        cabextract \
        xfonts-utils \
        curl \
        ca-certificates \
        unzip \
        python3-uno \
    && locale-gen ru_RU.UTF-8 kk_KZ.UTF-8 en_US.UTF-8 \
    && update-locale LANG=ru_RU.UTF-8 \
    && rm -rf /var/lib/apt/lists/*

ENV LANG=ru_RU.UTF-8
ENV LC_ALL=ru_RU.UTF-8
ENV HOME=/home/exporter

COPY install-fonts.sh /usr/local/bin/install-fonts.sh
RUN chmod +x /usr/local/bin/install-fonts.sh \
    && /usr/local/bin/install-fonts.sh

RUN install -d -m 755 /work/in /work/out \
    && useradd -ms /bin/bash exporter

WORKDIR /work

USER exporter

ENTRYPOINT ["soffice","--headless","--nologo","--norestore"]
CMD ["--help"]
