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

# Preserve the historical budget field in the admin API while legacy blobs remain readable.
MEDIA_DATABASE_LIMIT_BYTES = 100 * 1024 * 1024

R2_ACCOUNT_ID = os.getenv('R2_ACCOUNT_ID', '')
R2_ACCESS_KEY_ID = os.getenv('R2_ACCESS_KEY_ID', '')
R2_SECRET_ACCESS_KEY = os.getenv('R2_SECRET_ACCESS_KEY', '')
R2_BUCKET_NAME = os.getenv('R2_BUCKET_NAME', '')
R2_PUBLIC_CDN_URL = os.getenv('R2_PUBLIC_CDN_URL', '')
if R2_BUCKET_NAME and not all((R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)):
    raise RuntimeError('R2 storage requires an account ID and access credentials')

REDIS_URL = os.getenv('REDIS_URL', '')

PAYU_MERCHANT_KEY = os.getenv('PAYU_MERCHANT_KEY', '')
PAYU_MERCHANT_SALT = os.getenv('PAYU_MERCHANT_SALT', '')
PAYU_ENV = os.getenv('PAYU_ENV', 'test')
if PAYU_ENV not in {'test', 'live'}:
    raise RuntimeError('PAYU_ENV must be test or live')
if APP_ENV == 'staging' and PAYU_ENV == 'live':
    raise RuntimeError('Staging can only use PayU test mode')
PAYU_PUBLIC_BASE_URL = os.getenv('PAYU_PUBLIC_BASE_URL', '').rstrip('/')
PAYU_PRO_AMOUNT_INR = os.getenv('PAYU_PRO_AMOUNT_INR', '')
PAYU_BOOST_AMOUNT_INR = os.getenv('PAYU_BOOST_AMOUNT_INR', '')
