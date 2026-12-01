
#!/bin/sh
set -eu

# ==========================================
# 1. 构建选项
# ==========================================
BUILD_ALL="all"
BUILD_SERVER="server"
BUILD_YUKI="yuki"

BUILD="${BUILD:-$BUILD_ALL}"
STEP="${1:-}"

SERVER_IMAGE="chenchenzs/stellar-server-web:latest"
YUKI_IMAGE="chenchenzs/stellar-server-yuki:latest"

# ==========================================
# 2. 参数校验
# ==========================================
case "$BUILD" in
  all|server|yuki)
    echo "构建目标：$BUILD"
    ;;
  *)
    echo "错误：不支持的 BUILD：$BUILD"
    echo "允许的值：all、server、yuki"
    exit 1
    ;;
esac

case "$STEP" in
  server|yuki|server-image|yuki-image)
    ;;
  *)
    echo "错误：未知的 STEP：$STEP"
    exit 1
    ;;
esac

# ==========================================
# 3. 公共函数
# ==========================================
run_task() {
  name="$1"
  shift

  date "+开始 ${name}：%F %T"
  "$@"
  date "+结束 ${name}：%F %T"
}

# ==========================================
# 4. Docker 镜像构建和推送
# ==========================================
docker_build_push() {
  image="$1"
  dockerfile="$2"
  context="$3"
  name="$4"

  # 只允许 main 分支的 push 事件发布镜像
  if [ "${DRONE_BUILD_EVENT:-}" != "push" ] ||
     [ "${DRONE_BRANCH:-}" != "main" ]; then
    echo "当前事件或分支不发布镜像，跳过 ${name}"
    return 0
  fi

  # 检查 Docker CLI 和宿主机 Docker Daemon
  if ! command -v docker >/dev/null 2>&1; then
    echo "错误：当前镜像没有 Docker CLI"
    return 1
  fi

  docker --version

  if ! docker info >/dev/null 2>&1; then
    echo "错误：无法连接 Docker Daemon"
    echo "请检查 Docker Socket 挂载"
    return 1
  fi

  # 检查 Docker Hub 凭据
  if [ -z "${DOCKER_USERNAME:-}" ] ||
     [ -z "${DOCKER_PASSWORD:-}" ]; then
    echo "错误：Docker Hub 登录凭据未配置"
    return 1
  fi

  # 检查 Commit SHA
  commit_sha="${DRONE_COMMIT:-}"

  if ! printf '%s' "$commit_sha" | grep -Eq '^[0-9a-fA-F]{40}$'; then
    echo "错误：DRONE_COMMIT 不是有效的 40 位 Git SHA"
    return 1
  fi

  image_repo="${image%:*}"
  commit_image="${image_repo}:${commit_sha}"

  # 创建临时 Docker 凭据目录
  umask 077
  docker_config_dir="$(mktemp -d "${TMPDIR:-/tmp}/docker-config.XXXXXX")"
  old_docker_config="${DOCKER_CONFIG:-}"

  export DOCKER_CONFIG="$docker_config_dir"

  cleanup_docker_config() {
    docker logout >/dev/null 2>&1 || true
    rm -rf -- "$docker_config_dir"

    if [ -n "$old_docker_config" ]; then
      export DOCKER_CONFIG="$old_docker_config"
    else
      unset DOCKER_CONFIG
    fi
  }

  trap cleanup_docker_config 0
  trap 'exit 1' HUP INT TERM

  echo "开始发布 ${name}"
  echo "Latest 标签：$image"
  echo "Commit 标签：$commit_image"

  # Docker 登录
  run_task "${name} Docker Login" \
    sh -c 'printf "%s" "$DOCKER_PASSWORD" | docker login -u "$DOCKER_USERNAME" --password-stdin'

  # 一次构建，生成两个标签
  run_task "${name} Docker Build" \
    docker build \
      -t "$image" \
      -t "$commit_image" \
      -f "$dockerfile" \
      "$context"

  # 先推送 SHA 标签
  run_task "${name} Docker Push Commit" \
    docker push "$commit_image"

  # SHA 成功后才推送 latest
  run_task "${name} Docker Push Latest" \
    docker push "$image"

  echo "========== ${name} 镜像推送成功 =========="
  echo "Commit 镜像：$commit_image"
}

# ==========================================
# 5. 根据 STEP 执行任务
# ==========================================
case "$STEP" in

  server)
    if [ "$BUILD" = "all" ] || [ "$BUILD" = "server" ]; then
      echo "开始 NestJS 代码构建"

      cd apps/server

      node --version
      pnpm --version

      run_task "NestJS 依赖安装" \
        pnpm install --frozen-lockfile

      run_task "NestJS Build" \
        pnpm run build

      test -f dist/main.js

      echo "NestJS 代码构建完成"
    else
      echo "BUILD=$BUILD，跳过 NestJS 构建"
    fi
    ;;

  yuki)
    if [ "$BUILD" = "all" ] || [ "$BUILD" = "yuki" ]; then
      echo "开始 FastAPI 代码检查"

      cd apps/yuki

      python --version
      uv --version

      run_task "FastAPI 依赖安装" \
        uv sync --frozen

      run_task "Python 语法检查" \
        uv run python -m compileall -q main.py src

      run_task "FastAPI 应用检查" \
        uv run python -c "import main; assert main.app.title == 'Stellar Yuki API'"

      echo "FastAPI 代码检查完成"
    else
      echo "BUILD=$BUILD，跳过 FastAPI 检查"
    fi
    ;;

  server-image)
    if [ "$BUILD" = "all" ] || [ "$BUILD" = "server" ]; then
      docker_build_push \
        "$SERVER_IMAGE" \
        "apps/server/Dockerfile" \
        "apps/server" \
        "NestJS"
    else
      echo "BUILD=$BUILD，跳过 NestJS 镜像"
    fi
    ;;

  yuki-image)
    if [ "$BUILD" = "all" ] || [ "$BUILD" = "yuki" ]; then
      docker_build_push \
        "$YUKI_IMAGE" \
        "apps/yuki/Dockerfile" \
        "apps/yuki" \
        "FastAPI"
    else
      echo "BUILD=$BUILD，跳过 FastAPI 镜像"
    fi
    ;;

esac
