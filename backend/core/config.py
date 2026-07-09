from pathlib import Path
from pydantic_settings import BaseSettings
from pydantic import ConfigDict

# Get the base directory of the backend (two levels up from core/config.py)
BASE_DIR = Path(__file__).resolve().parent.parent

class Settings(BaseSettings):
    PROJECT_NAME: str = "AI Shopping Agent API"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "supersecretkeychangeinproduction1234567890"  # To be loaded from env
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days for dev convenience
    BACKEND_CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    
    # Databases
    DATABASE_URL: str = f"sqlite+aiosqlite:///{BASE_DIR.as_posix()}/shopping_agent.db"

    REDIS_URL: str = "redis://localhost:6379/0"
    QDRANT_URL: str = "http://localhost:6333"
    
    # External APIs
    TAVILY_API_KEY: str | None = None
    GROQ_API_KEY: str | None = None
    SERPAPI_API_KEY: str | None = None
    OPENAI_API_KEY: str | None = None
    GEMINI_API_KEY: str | None = None
    
    model_config = ConfigDict(
        case_sensitive=True,
        env_file=(str(BASE_DIR / ".env"), ".env")
    )

settings = Settings()
