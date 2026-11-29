import time
from langgraph.graph import END, StateGraph
from langchain_core.messages import HumanMessage
from rich import print as rprint
from src.agents.common.node import (
    chat_node,
    intent_node,
    interview_node,
    quiz_node,
    route_by_intent,
)
from langgraph.checkpoint.memory import MemorySaver
from src.agents.state import RouterState
from src.core.llm import getDeepseekModel

llm = getDeepseekModel()
builder = StateGraph(RouterState)

# 注册节点
builder.add_node("intent", intent_node)
builder.add_node("quiz", quiz_node)
builder.add_node("interview", interview_node)
builder.add_node("chat", chat_node)

# 入口固定
builder.set_entry_point("intent")

# ★ 条件边：intent 节点之后去哪，由 route_by_intent 的返回值决定
builder.add_conditional_edges(
    "intent",  # 从哪个节点出发
    route_by_intent,  # 路由函数
    {  # 返回值 → 目标节点 的映射
        "quiz": "quiz",
        "interview": "interview",
        "chat": "chat",
    },
)

# 三个分支都通向终点
builder.add_edge("quiz", END)
builder.add_edge("interview", END)
builder.add_edge("chat", END)

graph = builder.compile(checkpointer=MemorySaver())


def invoke_agent(message: str, thread_id: str) -> dict:
    """智能体统一入口：返回回复、意图、token 用量、模型名、耗时。"""
    config = {"configurable": {"thread_id": thread_id}}
    start = time.perf_counter()
    nodes = []  # 按执行顺序记录经过的节点名
    final_state = None
    for mode, data in graph.stream(
        {"messages": [HumanMessage(content=message)], "intent": ""},
        config=config,
        stream_mode=["updates", "values"],
    ):
        rprint(mode, data)
        if mode == "updates":
            nodes.extend(data.keys())
        elif mode == "values":
            final_state = data

    elapsed_ms = round((time.perf_counter() - start) * 1000)

    last_msg = final_state["messages"][-1]
    # 真 LLM 返回的消息才带这些元数据；quiz/interview 等模拟节点用 getattr 兜底为 None
    # rprint(last_msg)
    usage = getattr(last_msg, "usage_metadata", None)
    model_name = (getattr(last_msg, "response_metadata", {}) or {}).get("model_name")

    return {
        "content": last_msg.content,
        "intent": final_state.get("intent"),
        "nodes": nodes,
        "usage": usage,
        "model": model_name,
        "elapsed_ms": elapsed_ms,
    }
