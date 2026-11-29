FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_HTTP_TIMEOUT=300 \
    UV_HTTP_RETRIES=5 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app

# 固定 uv 版本，与 CI 保持一致
COPY --from=ghcr.io/astral-sh/uv:0.9.5 /uv /uvx /bin/

# 先复制依赖文件，利用 Docker 构建缓存
COPY pyproject.toml uv.lock README.md ./

# 先安装第三方依赖，不安装当前项目
RUN --mount=type=cache,id=stellar-yuki-uv,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project

# 复制业务代码
COPY . .

# 安装当前项目
RUN --mount=type=cache,id=stellar-yuki-uv,target=/root/.cache/uv \
    uv sync --frozen --no-dev

# 创建普通运行用户
RUN useradd --create-home --uid 10001 app \
    && chown -R app:app /app

USER app

EXPOSE 3034

CMD ["/app/.venv/bin/uvicorn", "main:app", "--host", "0.0.0.0", "--port", "3034"]