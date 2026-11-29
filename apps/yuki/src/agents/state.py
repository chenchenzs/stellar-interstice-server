from typing import Annotated, TypedDict
from langgraph.graph import add_messages


class RouterState(TypedDict):
    messages: Annotated[list, add_messages]  # 完整对话消息列表
    intent: str
