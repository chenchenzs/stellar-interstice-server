from fastapi import APIRouter

from src.agents.assistant import invoke_agent
from src.schemas.chat import ChatRequest, ChatResponse

router = APIRouter(prefix="/yuki", tags=["chat"])


@router.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest) -> ChatResponse:
    print(body)
    """供 Node BFF 调用的对话接口。"""
    return ChatResponse(**invoke_agent(body.message, body.thread_id))
