import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"


def load_env_file(path: Path):
    if not path.exists():
        return

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_env_file(ENV_FILE)


def get_required_env(name: str) -> str:
    value = os.getenv(name)
    if value:
        return value
    raise RuntimeError(f"Missing required environment variable: {name}")


DATABASE_URL = get_required_env("DATABASE_URL")
if DATABASE_URL.startswith('postgres://'):
    DATABASE_URL = 'postgresql://' + DATABASE_URL[len('postgres://'):]
APP_ENV = os.getenv('APP_ENV', 'development')
if APP_ENV == 'staging':
    from sqlalchemy.engine import make_url
    staging_url = make_url(DATABASE_URL)
    if '-pooler.' in (staging_url.host or ''):
        raise RuntimeError('Use the direct Neon endpoint (pooling off) for session-locked migrations')
    staging_sslmode = staging_url.query.get('sslmode', 'require')
    if staging_sslmode not in {'require', 'verify-ca', 'verify-full'}:
        raise RuntimeError('Staging database TLS is required')
    tls_options = {'sslmode': staging_sslmode}
    if (staging_url.host or '').endswith('.neon.tech'):
        import ssl
        tls_options['sslmode'] = 'verify-full'
        tls_options['sslrootcert'] = staging_url.query.get('sslrootcert') or ssl.get_default_verify_paths().cafile or '/etc/ssl/certs/ca-certificates.crt'
    DATABASE_URL = staging_url.update_query_dict(tls_options).render_as_string(hide_password=False)

SECRET_KEY = get_required_env("SECRET_KEY")
ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
if ALGORITHM not in {"HS256", "HS384", "HS512"}:
    raise RuntimeError("JWT_ALGORITHM must be an approved HMAC algorithm")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", os.getenv("RENDER_EXTERNAL_URL", "") if APP_ENV == "staging" else "http://localhost:8081").split(",")
    if origin.strip()
]
# Number of reverse proxies that append to X-Forwarded-For in front of the API (0 = ignore the header).
TRUSTED_PROXY_HOPS = int(os.getenv("TRUSTED_PROXY_HOPS", "0"))
if not 0 <= TRUSTED_PROXY_HOPS <= 3:
    raise RuntimeError("TRUSTED_PROXY_HOPS must be between 0 and 3")
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads"))).resolve()

SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
MAIL_FROM = os.getenv("MAIL_FROM", "")
RESET_TOKEN_TTL_MINUTES = 15
if APP_ENV in {"production", "staging"}:
    if len(SECRET_KEY) < 32 or SECRET_KEY.startswith("replace-"):
        raise RuntimeError("Hosted environments require a random SECRET_KEY of at least 32 characters")
    if not CORS_ORIGINS or any(not origin.startswith("https://") for origin in CORS_ORIGINS):
        raise RuntimeError("Hosted environments require explicit HTTPS CORS origins")
    if not DATABASE_URL.startswith(("postgresql://", "postgresql+psycopg2://")):
        raise RuntimeError("Hosted environments require PostgreSQL")

STAGING_SIGNUP_ENABLED = os.getenv('STAGING_SIGNUP_ENABLED', 'false').lower() == 'true'
if APP_ENV == 'staging':
    from urllib.parse import urlsplit
    if any(not urlsplit(origin).hostname or urlsplit(origin).hostname in {'localhost', '127.0.0.1'} or urlsplit(origin).username or urlsplit(origin).password or urlsplit(origin).query or urlsplit(origin).fragment or urlsplit(origin).path not in {'', '/'} for origin in CORS_ORIGINS):
        raise RuntimeError('Staging requires its hosted HTTPS origin')
    if make_url(DATABASE_URL).database != 'wson_staging':
        raise RuntimeError('Staging must use the separate wson_staging database')

# Free staging persists bounded media in PostgreSQL, never Render's ephemeral filesystem.
MEDIA_STORAGE = os.getenv('MEDIA_STORAGE', 'database' if APP_ENV == 'staging' else 'local')
if MEDIA_STORAGE not in {'local', 'database'}:
    raise RuntimeError('Unsupported media storage')
MEDIA_DATABASE_LIMIT_BYTES = int(os.getenv('MEDIA_DATABASE_LIMIT_MB', '100')) * 1024 * 1024
if not 1024 * 1024 <= MEDIA_DATABASE_LIMIT_BYTES <= 100 * 1024 * 1024:
    raise RuntimeError('Database test media budget must be between 1 and 100 MiB')
if APP_ENV == 'staging' and MEDIA_STORAGE != 'database':
    raise RuntimeError('Free staging must use persistent database media storage')
