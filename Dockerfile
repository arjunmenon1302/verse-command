FROM python:3.13-slim
WORKDIR /app
COPY server.py provider_cache.py trade_engine.py ./
COPY public ./public
ENV HOST=0.0.0.0 PORT=8080
RUN useradd -m app && install -d -m 0700 -o app -g app /app/.verse-cache
USER app
EXPOSE 8080
CMD ["python","server.py"]
