from django.conf import settings
from django.db import models
from django.db.models import Q


class BankTransaction(models.Model):
    class Source(models.TextChoices):
        EMAIL = "email", "Bank e-mail"
        STATEMENT = "statement", "Statement"
        MANUAL = "manual", "Manual / cash"
        CASSO = "casso", "Casso"  # dữ liệu cũ
        PAY2S = "pay2s", "Pay2S"  # dữ liệu cũ, trước khi chuyển sang SePay
        SEPAY = "sepay", "SePay"

    class Status(models.TextChoices):
        MATCHED = "matched", "Matched"
        REVIEW = "review", "Needs review"
        UNMATCHED = "unmatched", "Unmatched"
        IGNORED = "ignored", "Ignored"

    # Mã giao dịch của ngân hàng nếu có, không thì dấu vân tay (xem services). Unique để chống ghi trùng
    dedupe_key = models.CharField(max_length=64, unique=True)
    amount = models.PositiveBigIntegerField()
    content = models.CharField(max_length=500, blank=True)
    occurred_at = models.DateTimeField()
    source = models.CharField(max_length=10, choices=Source.choices)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.UNMATCHED)
    member = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                               on_delete=models.SET_NULL, related_name="bank_transactions")
    invoice = models.OneToOneField("funds.Invoice", null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="transaction")
    note = models.CharField(max_length=255, blank=True)
    raw = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="tx_amount_gt_0")]
        ordering = ["-occurred_at"]


class BankOutflow(models.Model):
    """Giao dịch tiền RA khỏi tài khoản ngân hàng của quỹ (do SePay gửi về)."""
    dedupe_key = models.CharField(max_length=64, unique=True)
    amount = models.PositiveBigIntegerField()
    content = models.CharField(max_length=500, blank=True)
    counterparty = models.CharField("Recipient", max_length=255, blank=True)
    occurred_at = models.DateTimeField()
    note = models.CharField("Note", max_length=500, blank=True)
    raw = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-occurred_at", "-id"]
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="outflow_amount_gt_0")]