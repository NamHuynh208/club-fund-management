from pathlib import Path
import environ



BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(
DEBUG=(bool, True),
)



environ.Env.read_env(BASE_DIR.parent / ".env")


SECRET_KEY = env(
"SECRET_KEY",
default="django-insecure-dev-only-change-this",
)

DEBUG = env.bool("DEBUG", default=True)

ALLOWED_HOSTS = env.list(
    "ALLOWED_HOSTS",
    default=env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"]),
)






INSTALLED_APPS = [
"django.contrib.admin",
"django.contrib.auth",
"django.contrib.contenttypes",
"django.contrib.sessions",
"django.contrib.messages",
"django.contrib.staticfiles",

"apps.accounts",
"apps.funds",
"apps.payments",
"apps.api",


]



MIDDLEWARE = [
"django.middleware.security.SecurityMiddleware",
"whitenoise.middleware.WhiteNoiseMiddleware",

"django.contrib.sessions.middleware.SessionMiddleware",
"django.middleware.common.CommonMiddleware",
"django.middleware.csrf.CsrfViewMiddleware",
"django.contrib.auth.middleware.AuthenticationMiddleware",
"apps.accounts.portal_sso.PortalSSOMiddleware",  # /api/: người dùng theo phiên Portal
"django.contrib.messages.middleware.MessageMiddleware",
"django.middleware.clickjacking.XFrameOptionsMiddleware",


]



ROOT_URLCONF = "config.urls"

TEMPLATES = [
{
"BACKEND": "django.template.backends.django.DjangoTemplates",
"DIRS": [],
"APP_DIRS": True,
"OPTIONS": {
"context_processors": [
"django.template.context_processors.request",
"django.contrib.auth.context_processors.auth",
"django.contrib.messages.context_processors.messages",
],
},
},
]

WSGI_APPLICATION = "config.wsgi.application"



DATABASES = {
"default": env.db(
"DATABASE_URL",
default="postgres://quy_app:nhatnamhuynh1607@db:5432/quy",
)
}



AUTH_USER_MODEL = "accounts.User"



AUTH_PASSWORD_VALIDATORS = [
{
"NAME": (
"django.contrib.auth.password_validation."
"UserAttributeSimilarityValidator"
),
},
{
"NAME": (
"django.contrib.auth.password_validation."
"MinimumLengthValidator"
),
},
{
"NAME": (
"django.contrib.auth.password_validation."
"CommonPasswordValidator"
),
},
{
"NAME": (
"django.contrib.auth.password_validation."
"NumericPasswordValidator"
),
},
]



LANGUAGE_CODE = "vi"

TIME_ZONE = "Asia/Ho_Chi_Minh"

USE_I18N = True
USE_TZ = True



SESSION_COOKIE_AGE = 60 * 60 * 24 * 14
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"



CSRF_COOKIE_HTTPONLY = False


# --- Email thật ---
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=False)

CSRF_TRUSTED_ORIGINS = env.list(
"CSRF_TRUSTED_ORIGINS",
default=["http://localhost:5173"],
)

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = env.bool("COOKIE_SECURE", default=False)
CSRF_COOKIE_SECURE = SESSION_COOKIE_SECURE

FRONTEND_URL = env(
"FRONTEND_URL",
default="http://localhost:5173",
)



MAGIC_LINK_TTL_MINUTES = env.int(
"MAGIC_LINK_TTL_MINUTES",
default=15,
)

# --- Đăng nhập chung qua Portal CLB (apps/accounts/portal_sso.py) ---
# PORTAL_URL: địa chỉ backend gọi Portal (mạng nội bộ Docker, vd http://portal:3000).
# PORTAL_HOST: Host gửi kèm để Portal nhận đúng subdomain (vd portal.hcmuschess.edu.vn);
#   để trống nếu PORTAL_URL đã là tên miền thật.
# PORTAL_LOGIN_URL / PORTAL_LOGOUT_URL: trang đăng nhập/đăng xuất chung, trình duyệt được chuyển tới.
# PORTAL_API_KEY: khóa riêng của Quỹ (= PORTAL_FUND_APP_API_KEY bên Portal) để đồng bộ danh sách thành viên.
PORTAL_URL = env("PORTAL_URL", default="http://127.0.0.1:3000")
PORTAL_HOST = env("PORTAL_HOST", default="")
PORTAL_SESSION_COOKIE = env("PORTAL_SESSION_COOKIE", default="uscc_session")
PORTAL_LOGIN_URL = env("PORTAL_LOGIN_URL", default="http://accounts.localtest.me:3000/login")
PORTAL_LOGOUT_URL = env("PORTAL_LOGOUT_URL", default="http://accounts.localtest.me:3000/logout")
PORTAL_API_KEY = env("PORTAL_API_KEY", default="")
# PORTAL_PUBLIC_URL: trang Portal cho nút "Back to Portal" (mặc định theo PORTAL_HOST).
PORTAL_PUBLIC_URL = env("PORTAL_PUBLIC_URL", default=f"https://{PORTAL_HOST}" if PORTAL_HOST else "http://portal.localtest.me:3000")



BANK_BIN = env(
"BANK_BIN",
default="",
)

BANK_ACCOUNT_NO = env(
"BANK_ACCOUNT_NO",
default="",
)

BANK_ACCOUNT_NAME = env(
"BANK_ACCOUNT_NAME",
default="",
)

OPENING_BALANCE = env.int(
"OPENING_BALANCE",
default=0,
)


IMAP_HOST = env(
"IMAP_HOST",
default="imap.gmail.com",
)

IMAP_USER = env(
"IMAP_USER",
default="",
)

IMAP_PASSWORD = env(
"IMAP_PASSWORD",
default="",
)

BANK_EMAIL_SENDER = env(
"BANK_EMAIL_SENDER",
default="",
)

STATEMENT_DATE_FORMAT = "%d/%m/%Y %H:%M:%S"



STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

STORAGES = {
"default": {
"BACKEND": "django.core.files.storage.FileSystemStorage",
},
"staticfiles": {
"BACKEND": (
"whitenoise.storage.CompressedManifestStaticFilesStorage"
),
},
}
# --- Bảo mật khi chạy thật ---
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"



DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = env("EMAIL_HOST", default="mailpit")
EMAIL_PORT = env.int("EMAIL_PORT", default=1025)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="quy@localhost")

PAY2S_WEBHOOK_TOKEN = env("PAY2S_WEBHOOK_TOKEN", default="")