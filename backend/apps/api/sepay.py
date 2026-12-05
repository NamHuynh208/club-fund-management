import hashlib
import hmac
import json
import logging
import time
from datetime import datetime

from django.conf import settings
from django.utils import timezone
from ninja import Router
from ninja.errors import HttpError

from apps.payments.models import BankOutflow, BankTransaction
from apps.payments.services import record_transaction

log = logging.getLogger(__name__)
router = Router(tags=["webhooks"])

# SePay ký kèm thời điểm gửi; lệch quá 5 phút coi như gửi lại (replay).
MAX_CLOCK_SKEW_SECONDS = 300


def _parse_when(s: str):
    """SePay gửi 'YYYY-MM-DD HH:mm:ss' theo giờ Việt Nam; phòng hờ ngân hàng chỉ trả ngày."""
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            return timezone.make_aware(datetime.strptime(s.strip(), fmt))
        except ValueError:
            continue
    return timezone.now()


def _authorized(request, secret: str, now: float) -> bool:
    """Nhận một trong hai kiểu xác thực của SePay, cùng một khóa:
    - HMAC-SHA256: X-SePay-Timestamp + X-SePay-Signature = "sha256=" + hex(HMAC(khóa, "<timestamp>.<body thô>"))
    - API Key: Authorization: Apikey <khóa>
    """
    key = secret.encode()
    signature = request.headers.get("X-SePay-Signature", "")
    stamp = request.headers.get("X-SePay-Timestamp", "")
    if signature or stamp:
        if not stamp.isdigit() or abs(now - int(stamp)) > MAX_CLOCK_SKEW_SECONDS:
            return False
        expected = hmac.new(key, stamp.encode() + b"." + request.body, hashlib.sha256).hexdigest()
        got = signature[7:] if signature[:7].lower() == "sha256=" else signature
        return hmac.compare_digest(got.strip().lower().encode(), expected.encode())

    auth = request.headers.get("Authorization", "")
    got = auth[7:].strip() if auth[:7].lower() == "apikey " else ""
    return bool(got) and hmac.compare_digest(got.encode(), key)


@router.post("/sepay", auth=None)
def sepay_webhook(request):
    secret = settings.SEPAY_WEBHOOK_SECRET
    if not secret:
        raise HttpError(503, "SEPAY_WEBHOOK_SECRET is not configured")
    if not _authorized(request, secret, time.time()):
        log.warning("SePay 401: có chữ ký=%s, có Authorization=%s",
                    bool(request.headers.get("X-SePay-Signature")), bool(request.headers.get("Authorization")))
        raise HttpError(401, "Unauthorized")

    try:
        it = json.loads(request.body)
    except ValueError:
        raise HttpError(400, "Invalid JSON")
    if not isinstance(it, dict):
        raise HttpError(400, "Expected one transaction object")

    # Mỗi request là một giao dịch. Thiếu id/số tiền thì bỏ qua nhưng vẫn trả success để SePay không gửi lại mãi.
    amount, tx_id = it.get("transferAmount"), it.get("id")
    if tx_id is None or isinstance(amount, bool) or not isinstance(amount, (int, float)) or amount <= 0:
        log.warning("SePay payload thiếu id hoặc số tiền")
        return {"success": True}

    kind = str(it.get("transferType") or "").lower()
    when = _parse_when(str(it.get("transactionDate") or ""))
    content = str(it.get("content") or "")
    # SePay tự nhận diện mã thanh toán (nếu đã cấu hình tiền tố) vào "code"; thêm vào nội dung nếu ngân hàng làm mất.
    code = it.get("code")
    if isinstance(code, str) and code and code.upper() not in content.upper():
        content = f"{code} {content}".strip()
    raw = json.dumps(it, ensure_ascii=False)[:2000]
    key = f"sepay-{tx_id}"

    if kind == "in":
        # Tiền VÀO: đối soát với hóa đơn
        tx, created = record_transaction(
            dedupe_key=key,
            amount=int(amount),
            content=content,
            occurred_at=when,
            source=BankTransaction.Source.SEPAY,
            raw=raw,
        )
        log.info("SePay tx %s %s -> %s", tx_id, "mới" if created else "trùng", tx.status)
    elif kind == "out":
        # Tiền RA: chỉ lưu để thủ quỹ xem và ghi chú
        _, created = BankOutflow.objects.get_or_create(
            dedupe_key=key,
            defaults=dict(amount=int(amount), content=content[:500], occurred_at=when, raw=raw),
        )
        log.info("SePay outflow %s %s", tx_id, "mới" if created else "trùng")
    # SePay chỉ coi là thành công khi nhận 200 + {"success": true}. Trùng/không khớp vẫn trả success.
    return {"success": True}
