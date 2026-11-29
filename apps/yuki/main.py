from fastapi import FastAPI

from src.api.chat import router as chat_router

app = FastAPI(title="Stellar Yuki API")


@app.get("/")
def root():
    return {"message": "Hello, FastAPI!"}


@app.get("/health")
def health():
    """健康检查，供 Node BFF / 部署探活使用。"""
    return {"status": "ok"}


app.include_router(chat_router)

