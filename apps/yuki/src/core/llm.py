from langchain_openai import ChatOpenAI

from src.core.config import settings


def getDeepseekModel() -> ChatOpenAI:
    """统一创建模型实例，以后换模型只改 .env，不动业务代码。"""
    return ChatOpenAI(
        model=settings.deepseek_model_name,
        api_key=settings.deepseek_api_key,
        base_url=settings.deepseek_api_url,
        temperature=0.7,
    )
