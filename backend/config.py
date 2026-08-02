from pydantic_settings import BaseSettings
from pathlib import Path


class Settings(BaseSettings):
    groq_api_key: str = ""
    default_model: str = "llama-3.1-8b-instant"
    storage_dir: Path = Path("storage")
    embedding_model: str = "all-MiniLM-L6-v2"
    chunk_size: int = 1000
    chunk_overlap: int = 150
    top_k: int = 5

    class Config:
        env_file = ".env"


settings = Settings()

# Ensure storage directory exists
settings.storage_dir.mkdir(parents=True, exist_ok=True)
Path("tmp").mkdir(exist_ok=True)
