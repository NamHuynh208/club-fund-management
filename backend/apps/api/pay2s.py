import hmac
import json
import logging
from datetime import datetime

from django.conf import settings
from django.utils import timezone
from ninja import Router
from ninja.errors import HttpError

from apps.payments.models import BankOutflow, BankTransaction
from apps.payments.services import record_transaction

log = logging.getLogger(__name__)
router = Router(tags=["webhooks"])


def _parse_when(s: str):
    """Pay2S gửi 'YYYY-MM-DD HH:mm:ss'; phòng hờ ngân hàng chỉ trả ngày."""
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            return timezone.make_aware(datetime.strptime(s.strip(), fmt))
        except ValueError:
            continue
    return timezone.now()


@router.post("/pay2s", auth=None)
def pay2s_webhook(request):
    token = settings.PAY2S_WEBHOOK_TOKEN
    if not token:
        raise HttpError(503, "PAY2S_WEBHOOK_TOKEN is not configured")

    # 1) Xác thực: Pay2S gửi header "Authorization: Bearer <token webhook>"
    auth = request.headers.get("Authorization", "")
    got = auth[7:].strip() if auth[:7].lower() == "bearer " else ""
    if not got or not hmac.compare_digest(got.encode(), token.encode()):
        log.warning("Pay2S 401: có header Authorization=%s", bool(auth))  # không ghi token ra log
        raise HttpError(401, "Unauthorized")

    try:
        payload = json.loads(request.body)
    except ValueError:
        raise HttpError(400, "Invalid JSON")
    txs = payload.get("transactions") if isinstance(payload, dict) else None
    if not isinstance(txs, list):
        raise HttpError(400, "Missing transactions array")

    # 2) Mỗi request có thể chứa nhiều giao dịch
    for it in txs:
        if not isinstance(it, dict):
            continue
        amount, tx_id = it.get("transferAmount"), it.get("id")
        if tx_id is None or not isinstance(amount, (int, float)) or amount <= 0:
            continue
        kind = str(it.get("transferType") or "").upper()
        when = _parse_when(it.get("transactionDate") or "")
        content = it.get("content") or ""
        raw = json.dumps(it, ensure_ascii=False)[:2000]
        key = f"pay2s-{tx_id}"

        if kind == "IN":
            # Tiền VÀO: đối soát với hóa đơn
            tx, created = record_transaction(
                dedupe_key=key,
                amount=int(amount),
                content=content,
                occurred_at=when,
                source=BankTransaction.Source.PAY2S,
                raw=raw,
            )
            log.info("Pay2S tx %s %s -> %s", tx_id, "mới" if created else "trùng", tx.status)
        elif kind == "OUT":
            # Tiền RA: chỉ lưu để thủ quỹ xem và ghi chú (Pay2S không gửi tên người nhận)
            _, created = BankOutflow.objects.get_or_create(
                dedupe_key=key,
                defaults=dict(amount=int(amount), content=content[:500],
                              occurred_at=when, raw=raw),
            )
            log.info("Pay2S outflow %s %s", tx_id, "mới" if created else "trùng")
    # Pay2S retry tới 5 lần nếu không nhận 200 + success true. Trùng/không khớp vẫn trả success.
    return {"success": True}
