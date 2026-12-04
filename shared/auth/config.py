import os
from typing import Optional
from pydantic import BaseModel
from dotenv import dotenv_values, find_dotenv


# Standalone auth accepts its own settings from .env. Importing the module must
# never export other services' credentials into this process.
def _dotenv_settings():
    auth_keys = {
        "AUTH_PORT",
        "AUTH_DATABASE_URL",
        "DATABASE_URL",
        "JWT_SECRET_KEY",
        "EVOLUTION_JWT_SECRET_KEY",
    }
    return {
        key: value
        for key, value in dotenv_values(find_dotenv()).items()
        if value is not None and (key in auth_keys or key.startswith("WORKOS_"))
    }


_file_settings = _dotenv_settings()


def _setting(key, default=None):
    return os.environ.get(key, _file_settings.get(key, default))


class AuthConfig(BaseModel):
    # Service settings
    PROJECT_NAME: str = "Axios Dual Auth Service (WorkOS)"
    VERSION: str = "2.0.0"
    PORT: int = int(_setting("AUTH_PORT", "8008"))
    API_V1_STR: str = "/api/v1"

    # WorkOS Organisational Credentials
    WORKOS_ORGANIZATIONAL_API_KEY: str = (
        _setting("WORKOS_ORGANIZATIONAL_API_KEY") or _setting("WORKOS_API_KEY") or ""
    )
    WORKOS_ORGANIZATIONAL_CLIENT_ID: str = (
        _setting("WORKOS_ORGANIZATIONAL_CLIENT_ID")
        or _setting("WORKOS_CLIENT_ID")
        or ""
    )

    # WorkOS Evolution (Demo) Credentials - Dedicated 'axios's eval auth' Application
    WORKOS_EVOLUTION_API_KEY: str = _setting("WORKOS_EVOLUTION_API_KEY") or ""
    WORKOS_EVOLUTION_CLIENT_ID: str = _setting("WORKOS_EVOLUTION_CLIENT_ID") or ""

    # JWT Secrets & Security Isolation
    # Strictly different secret keys to guarantee zero token forgery across boundaries
    JWT_SECRET_KEY: str = _setting("JWT_SECRET_KEY", "")
    EVOLUTION_JWT_SECRET_KEY: str = _setting("EVOLUTION_JWT_SECRET_KEY", "")
    JWT_ALGORITHM: str = "HS256"

    # Token Lifespans
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    EVOLUTION_SESSION_EXPIRE_HOURS: int = 8

    # Database URL
    DATABASE_URL: Optional[str] = _setting("AUTH_DATABASE_URL") or _setting(
        "DATABASE_URL"
    )

    # WorkOS Redirect URI
    WORKOS_REDIRECT_URI: str = _setting(
        "WORKOS_REDIRECT_URI", "http://localhost:3000/auth/callback"
    )


settings = AuthConfig()
