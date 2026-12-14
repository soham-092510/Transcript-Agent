import os
from pathlib import Path

# Base directory for the project
BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
DATA_DIR = BASE_DIR / "data"
SESSIONS_DIR = DATA_DIR / "sessions"
DOCS_DIR = BASE_DIR / "docs"

# Ensure runtime directories exist
SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
DOCS_DIR.mkdir(parents=True, exist_ok=True)

class Settings:
    PROJECT_NAME: str = "LearnLens AI"
    VERSION: str = "1.0.0"
    TAGLINE: str = "Show your AI what you are learning."
    API_PREFIX: str = "/api"
    HOST: str = "127.0.0.1"
    PORT: int = 8000
    
    # Model Configurations
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    DEFAULT_LLM_MODEL: str = os.getenv("DEFAULT_LLM_MODEL", "qwen2.5:latest")
    DEFAULT_VLM_MODEL: str = os.getenv("DEFAULT_VLM_MODEL", "qwen2.5-vl:latest")
    IS_CLOUD: bool = bool(os.getenv("RENDER"))
    WHISPER_MODEL: str = os.getenv("WHISPER_MODEL", "tiny.en")
    WHISPER_LANGUAGE: str = os.getenv("WHISPER_LANGUAGE", "en")
    DEFAULT_LLM_TEMPERATURE: float = float(os.getenv("DEFAULT_LLM_TEMPERATURE", "0.6"))
    ACTIVE_LLM_PROVIDER: str = os.getenv("ACTIVE_LLM_PROVIDER", "ollama")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
    
    # Latency & Concurrency Safeguards
    # Fast mode delivers instant (<1ms) grounded synthesis during meetings so Ollama never pegs CPU or lags
    FAST_MODE: bool = os.getenv("FAST_MODE", "true").lower() in ("true", "1")
    IS_CLOUD: bool = bool(os.getenv("RENDER"))
    ENABLE_LIVE_VLM: bool = os.getenv("ENABLE_LIVE_VLM", "false").lower() in ("true", "1")
    # Thread-capped (cpu_threads=1) live Whisper for lecture tab audio streaming
    ENABLE_LIVE_WHISPER: bool = os.getenv("ENABLE_LIVE_WHISPER", "true").lower() in ("true", "1")
    OLLAMA_TIMEOUT_SEC: float = float(os.getenv("OLLAMA_TIMEOUT_SEC", "15.0"))
    OLLAMA_CONNECT_TIMEOUT_SEC: float = float(os.getenv("OLLAMA_CONNECT_TIMEOUT_SEC", "1.5"))
    MODEL_CHECK_CACHE_TTL_SEC: float = 120.0
    WHISPER_CONCURRENCY_LIMIT: int = 1
    
    # Processing limits & parameters
    FRAME_SAMPLE_INTERVAL_SEC: float = 2.0
    PERCEPTUAL_HASH_DIFF_THRESHOLD: int = 4
    MIN_OCR_CHARS_SIGNIFICANT: int = 15
    MAX_SESSION_FRAMES_IN_PPT: int = 15
    
    # Security & Authentication
    GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "")
    SESSION_SECRET: str = os.getenv("SESSION_SECRET", "")
    ALLOWED_ORIGINS: str = os.getenv("ALLOWED_ORIGINS", "")
    RATE_LIMIT_ENABLED: bool = os.getenv("RATE_LIMIT_ENABLED", "true").lower() in ("true", "1")
    
    # Database
    DB_PATH: Path = DATA_DIR / "learnlens.db"

settings = Settings()

