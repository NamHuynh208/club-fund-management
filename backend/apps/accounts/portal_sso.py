"""Đăng nhập chung qua Portal CLB.

Trình duyệt giữ cookie `uscc_session` (domain chung `.hcmuschess.edu.vn`). Với mỗi request /api/,
backend gửi cookie đó sang Portal `/api/v1/session` để biết ai đang đăng nhập và có quyền gì.
App Quỹ không giữ mật khẩu hay mã đăng nhập nào; quyền thủ quỹ = quyền `fund:manage` trong Portal.
"""
import hashlib
import json
import logging
import urllib.error
import urllib.request

from django.conf import settings
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache

from .models import User

log = logging.getLogger(__name__)

TREASURER_PERMISSION = "fund:manage"
CACHE_SECONDS = 30  # đổi quyền / khóa tài khoản trong Portal có hiệu lực ở Quỹ sau tối đa 30 giây


def _get_json(path: str, headers: dict) -> tuple[int, dict | None]:
    headers = {"Accept": "application/json", **headers}
    if settings.PORTAL_HOST:
        headers["Host"] = settings.PORTAL_HOST  # gọi Portal trong mạng nội bộ nhưng vẫn đúng subdomain portal.*
    req = urllib.request.Request(settings.PORTAL_URL.rstrip("/") + path, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as err:
        return err.code, None


def fetch_identity(session_cookie: str) -> dict | None:
    """Danh tính từ Portal, hoặc None nếu chưa đăng nhập / Portal không trả lời (đóng cửa khi lỗi)."""
    key = "portal-sso:" + hashlib.sha256(session_cookie.encode()).hexdigest()
    cached = cache.get(key)
    if cached is not None:
        return cached or None
    try:
        status, body = _get_json("/api/v1/session", {"Cookie": f"{settings.PORTAL_SESSION_COOKIE}={session_cookie}"})
    except (OSError, ValueError):
        log.exception("Không gọi được Portal để kiểm tra đăng nhập")
        return None
    identity = body if status == 200 and body and body.get("authenticated") else None
    cache.set(key, identity or {}, CACHE_SECONDS)
    return identity


def is_treasurer(identity: dict) -> bool:
    return bool(identity.get("isRootAdmin")) or TREASURER_PERMISSION in identity.get("permissions", [])


def sync_user(identity: dict) -> User:
    """Khớp người dùng Quỹ theo email (tạo mới nếu lần đầu). Vai trò luôn lấy theo Portal."""
    email = identity["email"].strip().lower()
    role = User.Role.TREASURER if is_treasurer(identity) else User.Role.MEMBER
    user = User.objects.filter(email__iexact=email).first()
    if user is None:
        return User.objects.create_user(email, full_name=identity.get("name") or email, role=role)
    changed = []
    if user.role != role:
        user.role = role
        changed.append("role")
    if identity.get("name") and user.full_name != identity["name"]:
        user.full_name = identity["name"]
        changed.append("full_name")
    if changed:
        user.save(update_fields=changed)
    return user


class PortalSSOMiddleware:
    """Đặt request.user cho /api/ theo phiên Portal. Đặt sau AuthenticationMiddleware.

    /admin/ của Django vẫn dùng đăng nhập riêng của Django (chỉ dành cho người vận hành server).
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path.startswith("/api/"):
            request.user = self._resolve(request)
        return self.get_response(request)

    def _resolve(self, request):
        cookie = request.COOKIES.get(settings.PORTAL_SESSION_COOKIE)
        identity = fetch_identity(cookie) if cookie else None
        if not identity:
            return AnonymousUser()
        user = sync_user(identity)
        # Thủ quỹ vẫn có thể khóa riêng ở Quỹ; người bị khóa coi như chưa đăng nhập.
        return user if user.is_active else AnonymousUser()


def fetch_portal_roster() -> list[dict]:
    """Thành viên nhiệm kỳ hiện tại từ Portal (khóa API riêng của Quỹ)."""
    status, body = _get_json("/api/v1/club-members", {"X-API-Key": settings.PORTAL_API_KEY})
    if status != 200 or not body or not body.get("success"):
        raise RuntimeError(f"Portal trả {status} khi lấy danh sách thành viên")
    return body["data"]


def sync_roster(members: list[dict]) -> dict:
    """Tạo user Quỹ cho thành viên chưa có; cập nhật họ tên. Không xóa ai (dữ liệu thu chi giữ nguyên)."""
    created = updated = 0
    for m in members:
        email = (m.get("email") or "").strip().lower()
        if not email:
            continue
        user = User.objects.filter(email__iexact=email).first()
        if user is None:
            User.objects.create_user(email, full_name=m.get("name") or email)
            created += 1
        elif m.get("name") and user.full_name != m["name"]:
            user.full_name = m["name"]
            user.save(update_fields=["full_name"])
            updated += 1
    return {"created": created, "updated": updated, "total": len(members)}
