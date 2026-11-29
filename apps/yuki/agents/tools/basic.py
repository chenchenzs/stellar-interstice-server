from langchain_core.tools import tool


@tool
def get_weather(city: str) -> str:
    """查询指定城市今天的天气。"""
    # 演示用的假数据，以后可替换成真实天气 API
    return f"{city} 今天晴，气温 22°C。"
