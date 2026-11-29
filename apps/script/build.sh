#!/bin/bash
set -e

# ==========================================
# 1. 构建选项
# ==========================================
BUILD_ALL="all"
BUILD_SERVER="server"
BUILD_YUKI="yuki"

BUILD="${BUILD:-$BUILD_ALL}"
STEP="${1:-}"

# Docker Hub 镜像
SERVER_IMAGE="chenchenzs/stellar-server:latest"
YUKI_IMAGE="chenchenzs/stellar-server-yuki:latest"

# ==========================================
# 2. 参数校验
# ==========================================
case "$BUILD" in
  "$BUILD_ALL"|"$BUILD_SERVER"|"$BUILD_YUKI")
    echo "构建目标：$BUILD"
    ;;
  *)
    echo "错误：不支持的 BUILD：$BUILD"
    echo "允许的值：all、server、yuki"
    exit 1
    ;;
esac

case "$STEP" in
  server|yuki)
    ;;
  *)
    echo "错误：未知的 STEP：$STEP"
    echo "允许的值：server、yuki"
    exit 1
    ;;
esac

# ==========================================
# 3. 公共函数
# ==========================================
run_task() {
  local name="$1"
  shift

  date "+开始 ${name}：%F %T"
  "$@"
  date "+结束 ${name}：%F %T"
}

# ==========================================
# 4. Docker 检查
# ==========================================
check_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "错误：当前 CI 镜像没有安装 Docker CLI"
    return 1
  fi

  docker --version

  if ! docker info >/dev/null 2>&1; then
    echo "错误：无法连接 Docker Daemon"
    echo "请检查 Drone Runner 是否挂载了 Docker Socket"
    return 1
  fi
}

# ==========================================
# 5. Docker 镜像构建与推送
# ==========================================
docker_build_push() {
  local image="$1"
  local dockerfile="$2"
  local context="$3"
  local name="$4"

  local docker_config_dir
  local commit_sha="${DRONE_COMMIT:-}"
  local image_repo="${image%:*}"
  local commit_image

  # 仅在 main 分支 push 时发布镜像
  if [[ "${DRONE_BUILD_EVENT:-}" != "push" || "${DRONE_BRANCH:-}" != "main" ]]; then
    echo "当前事件或分支不发布镜像，跳过 Docker 构建和推送"
    return 0
  fi

  # 只有需要发布镜像时才检查 Docker
  check_docker

  # 检查 Docker Hub 凭据
  if [[ -z "${DOCKER_USERNAME:-}" || -z "${DOCKER_PASSWORD:-}" ]]; then
    echo "错误：Docker Hub 登录凭据未配置"
    return 1
  fi

  # 检查 Git Commit SHA
  if [[ ! "$commit_sha" =~ ^[0-9a-fA-F]{40}$ ]]; then
    echo "错误：DRONE_COMMIT 未配置或不是有效的 40 位 Git SHA"
    return 1
  fi

  commit_image="${image_repo}:${commit_sha}"

  # 创建临时 Docker 配置目录
  docker_config_dir="$(mktemp -d "${TMPDIR:-/tmp}/docker-config.XXXXXX")"
  chmod 700 "$docker_config_dir"

  # 保存原来的 Docker 配置
  local old_docker_config="${DOCKER_CONFIG:-}"
  export DOCKER_CONFIG="$docker_config_dir"

  # 无论成功或失败，都清理临时凭据
  cleanup_docker_config() {
    docker logout >/dev/null 2>&1 || true
    rm -rf -- "$docker_config_dir"

    if [[ -n "$old_docker_config" ]]; then
      export DOCKER_CONFIG="$old_docker_config"
    else
      unset DOCKER_CONFIG
    fi
  }

  trap cleanup_docker_config EXIT

  echo "开始发布 ${name} 镜像"
  echo "Latest 标签：$image"
  echo "Commit 标签：$commit_image"

  # Docker 登录
  run_task "${name} Docker Login" \
    bash -c 'printf "%s" "$DOCKER_PASSWORD" | docker login -u "$DOCKER_USERNAME" --password-stdin'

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

  # SHA 推送成功后再更新 latest
  run_task "${name} Docker Push Latest" \
    docker push "$image"

  echo "========== ${name} 镜像推送成功 =========="
  echo "Commit 镜像：$commit_image"
}

# ==========================================
# 6. 根据 STEP 执行任务
# ==========================================
case "$STEP" in

  # ----------------------------------------
  # NestJS 检查、构建和推送
  # ----------------------------------------
  server)
    if [[ "$BUILD" == "$BUILD_ALL" || "$BUILD" == "$BUILD_SERVER" ]]; then
      echo "开始 NestJS 项目构建"

      cd apps/server

      node --version
      pnpm --version

      run_task "NestJS 依赖安装" \
        pnpm install --frozen-lockfile

      run_task "NestJS Build" \
        pnpm run build

      test -f dist/main.js

      cd ../..

      echo "NestJS 项目构建完成"

      docker_build_push \
        "$SERVER_IMAGE" \
        "apps/server/Dockerfile" \
        "apps/server" \
        "NestJS"
    else
      echo "BUILD=$BUILD，跳过 NestJS 构建"
    fi
    ;;

  # ----------------------------------------
  # FastAPI 检查、构建和推送
  # ----------------------------------------
  yuki)
    if [[ "$BUILD" == "$BUILD_ALL" || "$BUILD" == "$BUILD_YUKI" ]]; then
      echo "开始 FastAPI 项目构建"

      cd apps/yuki

      python --version
      uv --version

      run_task "FastAPI 依赖安装" \
        uv sync --frozen

      run_task "Python 语法检查" \
        uv run python -m compileall -q main.py src

      run_task "FastAPI 应用检查" \
        uv run python -c "import main; assert main.app.title == 'Stellar Yuki API'"

      cd ../..

      echo "FastAPI 项目构建完成"

      docker_build_push \
        "$YUKI_IMAGE" \
        "apps/yuki/Dockerfile" \
        "apps/yuki" \
        "FastAPI"
    else
      echo "BUILD=$BUILD，跳过 FastAPI 构建"
    fi
    ;;

esac