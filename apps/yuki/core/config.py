from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """读取 .env 的全局配置。"""

    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    deepseek_api_key: str = "sk-placeholder"
    deepseek_api_url: str = "https://api.deepseek.com"
    deepseek_model_name: str = "deepseek-flash"


settings = Settings()
