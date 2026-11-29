from langchain_core.messages import AIMessage

from src.agents.state import RouterState
from src.core.llm import getDeepseekModel

llm = getDeepseekModel()


def intent_node(state: RouterState):
    """根据用户输入识别意图。"""
    msg = state["messages"][-1].content  # ← 最新一条 HumanMessage 的文本
    if "测" in msg or "题" in msg:
        intent = "quiz"
    elif "面试" in msg:
        intent = "interview"
    else:
        intent = "chat"
    print(f"[intent] 识别为：{intent}")
    return {"intent": intent}


def quiz_node(state: RouterState):
    text = state["messages"][-1].content
    return {"messages": [AIMessage(content=f"【测验模式】收到：{text}，准备给你抽题")]}


def interview_node(state: RouterState):
    text = state["messages"][-1].content
    return {"messages": [AIMessage(content=f"【面试模式】收到：{text}，开始模拟面试")]}


def chat_node(state: RouterState):
    """闲聊模式：把完整消息历史发给 DeepSeek，返回模型回复。"""
    response = llm.invoke(state["messages"])
    return {"messages": [response]}


def route_by_intent(state: RouterState) -> str:
    return state["intent"]
