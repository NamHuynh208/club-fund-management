import logging
from datetime import date

from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from ninja import Field, Router, Schema
from ninja.errors import HttpError
from ninja.security import SessionAuth

from apps.accounts.models import User
from apps.accounts.portal_sso import fetch_portal_roster, sync_roster
from apps.funds.audit import log as audit
from apps.funds.models import Expense, FeePeriod, Invoice
from apps.payments.models import BankOutflow

log = logging.getLogger(__name__)


class TreasurerAuth(SessionAuth):
    """Phải đăng nhập, đang hoạt động và là thủ quỹ. Sai thì trả 401."""
    def authenticate(self, request, key):
        u = request.user
        if u.is_authenticated and u.is_active and u.is_treasurer:
            return u


router = Router(auth=TreasurerAuth(), tags=["treasurer-extra"])   # gắn vào /treasurer


# ---------- Schemas ----------
class PeriodUpdateIn(Schema):
    name: str = Field(..., min_length=1, max_length=120)
    amount: int = Field(..., gt=0)
    due_date: date

class NoteIn(Schema):
    note: str = ""

class MemberUpdateIn(Schema):
    role: str | None = None          # không còn sửa ở đây: vai trò thủ quỹ cấp trong Portal (quyền fund:manage)
    is_active: bool | None = None


# ---------- Thủ quỹ: đồng bộ thành viên từ Portal ----------
@router.post("/members/sync")
def members_sync(request):
    """Thành viên do Portal CLB quản lý; nút này kéo danh sách nhiệm kỳ hiện tại về để lập kỳ thu."""
    try:
        result = sync_roster(fetch_portal_roster())
    except (OSError, RuntimeError, ValueError):
        log.exception("Đồng bộ thành viên từ Portal thất bại")
        raise HttpError(502, "Couldn't fetch the member list from the Portal.")
    audit(request.user, "member.sync", f"created={result['created']} updated={result['updated']}")
    return result


# ---------- Thủ quỹ: sửa / xóa kỳ thu ----------
@router.post("/periods/{period_id}/update")
def update_period(request, period_id: int, data: PeriodUpdateIn):
    name = data.name.strip()
    if not name:
        raise HttpError(400, "The period name can't be empty.")
    with transaction.atomic():
        p = get_object_or_404(FeePeriod.objects.select_for_update(), pk=period_id)
        old_amount = p.amount
        p.name, p.amount, p.due_date = name, data.amount, data.due_date
        p.save(update_fields=["name", "amount", "due_date"])
        changed = 0
        if data.amount != old_amount:
            # Chỉ hóa đơn CHƯA ĐÓNG đổi theo số tiền mới
            changed = p.invoices.filter(status=Invoice.Status.PENDING).update(amount=data.amount)
    audit(request.user, "period.update", f"period={p.pk} amount={old_amount}->{data.amount} invoices={changed}")
    return {"ok": True, "updated_invoices": changed}


@router.post("/periods/{period_id}/delete")
def delete_period(request, period_id: int):
    with transaction.atomic():
        p = get_object_or_404(FeePeriod.objects.select_for_update(), pk=period_id)
        if p.invoices.filter(status=Invoice.Status.PAID).exists():
            raise HttpError(400, "Members have already paid in this period, so it can't be deleted. "
                                 "Edit the period, or cancel the unpaid invoices one by one.")
        label = f"{p.pk} {p.name}"
        p.invoices.all().delete()
        p.delete()
    audit(request.user, "period.delete", f"period={label}")
    return {"ok": True}


@router.post("/invoices/{invoice_id}/cancel")
def cancel_invoice(request, invoice_id: int):
    with transaction.atomic():
        inv = get_object_or_404(Invoice.objects.select_for_update(),
                                pk=invoice_id, status=Invoice.Status.PENDING)
        inv.status = Invoice.Status.CANCELLED
        inv.save(update_fields=["status"])
    audit(request.user, "invoice.cancel", f"invoice={invoice_id}")
    return {"ok": True}


# ---------- Thủ quỹ: lịch sử chuyển đi ----------
@router.get("/outflows")
def outflows(request):
    total = BankOutflow.objects.aggregate(s=Sum("amount"))["s"] or 0
    items = BankOutflow.objects.all()[:300]
    return {
        "total": total,
        "items": [{"id": o.id, "amount": o.amount, "content": o.content,
                   "counterparty": o.counterparty, "occurred_at": o.occurred_at,
                   "note": o.note} for o in items],
    }


@router.post("/outflows/{oid}/note")
def outflow_note(request, oid: int, data: NoteIn):
    o = get_object_or_404(BankOutflow, pk=oid)
    o.note = data.note.strip()[:500]
    o.save(update_fields=["note"])
    audit(request.user, "outflow.note", f"outflow={o.pk}")
    return {"ok": True}


# ---------- Thủ quỹ: quản lý thành viên ----------
@router.post("/members/{uid}/update")
def member_update(request, uid: int, data: MemberUpdateIn):
    """Khóa/mở tài khoản ở Quỹ. Không được tự sửa tài khoản của chính mình."""
    if uid == request.user.pk:
        raise HttpError(400, "You can't change your own account.")
    if data.role is not None:
        raise HttpError(400, "The treasurer role is granted in the club Portal (fund:manage permission).")
    u = get_object_or_404(User, pk=uid)
    changed = []
    if data.is_active is not None:
        u.is_active = data.is_active
        changed.append(f"active={data.is_active}")
    u.save()
    audit(request.user, "member.update", f"user={u.pk} " + " ".join(changed))
    return {"ok": True, "changed": changed}


# ---------- Thủ quỹ: xóa khoản chi ----------
@router.post("/expenses/{eid}/delete")
def expense_delete(request, eid: int):
    e = get_object_or_404(Expense, pk=eid)
    label = f"{e.pk} amount={e.amount}"
    e.delete()
    audit(request.user, "expense.delete", label)
    return {"ok": True}


# ---------- Thủ quỹ: nhật ký thao tác ----------
@router.get("/audit")
def audit_list(request, limit: int = 200):
    from apps.funds.models import AuditLog
    qs = (AuditLog.objects.select_related("user")
          .order_by("-created_at")[: max(1, min(limit, 500))])
    return {"items": [{
        "id": a.id, "action": a.action, "detail": a.detail,
        "user": a.user.full_name if a.user else "(system)",
        "created_at": a.created_at,
    } for a in qs]}