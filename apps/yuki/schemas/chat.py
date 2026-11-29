from pydantic import BaseModel


class ChatRequest(BaseModel):
    message: str
    thread_id: str


class ChatResponse(BaseModel):
    content: str
    nodes: list | None = None  # 按执行顺序记录经过的节点名
    intent: str | None = None
    usage: dict | None = None  # token 用量：{input_tokens, output_tokens, total_tokens}
    model: str | None = None  # 实际使用的模型名
    elapsed_ms: int | None = None  # 本次图运行耗时（毫秒）
