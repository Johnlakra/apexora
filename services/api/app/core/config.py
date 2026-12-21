from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "Apexora API"
    ENV: str = "development"  # development | staging | production
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/apexora"

    SECRET_KEY: str = "change-me-in-env-at-least-32-characters-long"
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 7
    REFRESH_TOKEN_REMEMBER_DAYS: int = 30
    REFRESH_COOKIE_NAME: str = "apx_rt"
    COOKIE_SECURE: bool = False  # True in production (HTTPS)
    COOKIE_SAMESITE: str = "lax"  # "none" if ERP and API are on different sites in production

    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:3001"

    WEB_URL: str = "http://localhost:3000"
    ERP_URL: str = "http://localhost:3001"
    API_PUBLIC_URL: str = "http://localhost:8000"
    REVALIDATE_SECRET: str = "change-me-revalidate"

    MEDIA_ROOT: str = "storage"
    MEDIA_URL: str = "/media"

    SMTP_HOST: str = "localhost"
    SMTP_PORT: int = 1025
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_TLS: bool = False
    MAIL_FROM: str = "Apexora Holidays <hello@apexoraholidays.com>"
    SALES_NOTIFY_EMAIL: str = ""

    SUPERADMIN_EMAIL: str = "admin@apexoraholidays.com"
    SUPERADMIN_PASSWORD: str = "ChangeMe@123"
    SUPERADMIN_NAME: str = "Super Admin"

    ENQUIRY_RATE_LIMIT: str = "5/minute"
    LOGIN_RATE_LIMIT: str = "10/minute"
    PDF_ENABLED: bool = True
    # "browser": "Download PDF" opens the website's print page and the visitor saves it with the browser's
    # print dialog (no Chromium on the server). "server": the API renders the PDF with Playwright.
    PDF_MODE: str = "browser"
    PDF_CHROME_PATH: str = ""  # optional: use an installed Chrome/Chromium instead of Playwright's download

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def server_pdf(self) -> bool:
        return self.PDF_MODE == "server"

    @property
    def is_prod(self) -> bool:
        return self.ENV == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
