"""Test cho toàn bộ API chính: đăng nhập qua Portal, kỳ thu, giao dịch,
SePay webhook và các endpoint mới (members, expenses, audit, history, remind)."""
import hashlib
import hmac
import json
import time
from datetime import date, timedelta
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from apps.accounts import portal_sso
from apps.accounts.models import User
from apps.funds.models import AuditLog, Expense, FeePeriod, Invoice
from apps.payments.models import BankOutflow, BankTransaction
from apps.payments.services import record_transaction

_REAL_FETCH = portal_sso.fetch_identity  # lấy trước khi setUpModule thay bằng bản giả


def _fake_fetch_identity(cookie):
    """Cookie "test-<pk>" = đã đăng nhập Portal là user đó; thủ quỹ = có quyền fund:manage."""
    if not cookie.startswith("test-"):
        return None
    user = User.objects.filter(pk=int(cookie[5:])).first()
    if not user:
        return None
    perms = ["fund:manage"] if user.role == User.Role.TREASURER else []
    return {"authenticated": True, "email": user.email, "name": user.full_name,
            "isRootAdmin": False, "permissions": perms}


def portal_login(client, user):
    """Thay cho force_login: trình duyệt mang cookie phiên Portal, middleware hỏi Portal (giả)."""
    client.cookies["uscc_session"] = f"test-{user.pk}"


_patcher = mock.patch("apps.accounts.portal_sso.fetch_identity", _fake_fetch_identity)


def setUpModule():
    _patcher.start()


def tearDownModule():
    _patcher.stop()


class PortalSSOTests(TestCase):
    """Middleware và fetch_identity thật, chỉ giả phần gọi HTTP sang Portal."""

    def setUp(self):
        cache.clear()
        self.c = Client()
        self.c.cookies["uscc_session"] = "signed-cookie-value"
        real = mock.patch("apps.accounts.portal_sso.fetch_identity", _REAL_FETCH)
        real.start()
        self.addCleanup(real.stop)

    def portal_says(self, status, body=None):
        return mock.patch("apps.accounts.portal_sso._get_json", return_value=(status, body))

    def ident(self, email, name, perms=(), root=False):
        return {"authenticated": True, "email": email, "name": name, "isRootAdmin": root, "permissions": list(perms)}

    def test_no_cookie_is_401(self):
        self.assertEqual(Client().get("/api/me").status_code, 401)

    def test_first_visit_creates_member_from_portal(self):
        with self.portal_says(200, self.ident("New@X.vn", "Pham Moi")) as call:
            r = self.c.get("/api/me")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["email"], "new@x.vn")
        self.assertEqual(r.json()["role"], "member")
        # Cookie của trình duyệt được chuyển nguyên sang Portal
        self.assertEqual(call.call_args.args[1]["Cookie"], "uscc_session=signed-cookie-value")

    def test_treasurer_comes_from_portal_permission_and_can_be_taken_back(self):
        u = User.objects.create_user("tq@x.vn", full_name="Thu Quy")
        with self.portal_says(200, self.ident("tq@x.vn", "Thu Quy", ["fund:manage"])):
            self.assertEqual(self.c.get("/api/treasurer/overview").status_code, 200)
        u.refresh_from_db()
        self.assertEqual(u.role, "treasurer")
        cache.clear()
        with self.portal_says(200, self.ident("tq@x.vn", "Thu Quy")):
            self.assertEqual(self.c.get("/api/treasurer/overview").status_code, 401)
        u.refresh_from_db()
        self.assertEqual(u.role, "member")

    def test_root_admin_is_treasurer(self):
        with self.portal_says(200, self.ident("root@x.vn", "Root", root=True)):
            self.assertEqual(self.c.get("/api/treasurer/overview").status_code, 200)

    def test_signed_out_or_portal_down_is_401(self):
        with self.portal_says(401, {"authenticated": False}):
            self.assertEqual(self.c.get("/api/me").status_code, 401)
        cache.clear()
        with mock.patch("apps.accounts.portal_sso._get_json", side_effect=OSError("down")):
            self.assertEqual(self.c.get("/api/me").status_code, 401)

    def test_locked_in_quy_is_401(self):
        User.objects.create_user("locked@x.vn", full_name="Bi Khoa", is_active=False)
        with self.portal_says(200, self.ident("locked@x.vn", "Bi Khoa")):
            self.assertEqual(self.c.get("/api/me").status_code, 401)

    def test_identity_is_cached_briefly(self):
        with self.portal_says(200, self.ident("c@x.vn", "C")) as call:
            self.c.get("/api/me")
            self.c.get("/api/me")
        self.assertEqual(call.call_count, 1)

    def test_auth_config_points_to_portal(self):
        r = Client().get("/api/auth/config").json()
        self.assertIn("/login", r["login_url"])
        self.assertIn("/logout", r["logout_url"])


class MemberInvoiceTests(TestCase):
    def test_my_invoices_hide_qr_when_paid(self):
        member = User.objects.create_user("member@x.vn", full_name="Nguyen Van A")
        p = FeePeriod.objects.create(name="T10", amount=50_000, due_date=date.today())
        Invoice.objects.create(member=member, period=p, amount=50_000,
                               status=Invoice.Status.PAID, paid_at=timezone.now())
        c = Client()
        portal_login(c, member)
        data = c.get("/api/me/invoices").json()
        self.assertIsNone(data["invoices"][0]["qr_payload"])
        self.assertIn("account_no", data["bank"])


class TreasurerBase(TestCase):
    def setUp(self):
        self.treasurer = User.objects.create_user("thuquy@x.vn", full_name="Tran Thu Quy", role="treasurer")
        self.member = User.objects.create_user("member@x.vn", full_name="Nguyen Van A")
        self.c = Client()
        portal_login(self.c, self.treasurer)

    def post_json(self, path, body):
        return self.c.post(path, data=json.dumps(body), content_type="application/json")


class OverviewTests(TreasurerBase):
    def test_overview_has_monthly_and_counts(self):
        p = FeePeriod.objects.create(name="T10", amount=50_000, due_date=date.today())
        Invoice.objects.create(member=self.member, period=p, amount=50_000,
                               status=Invoice.Status.PAID, paid_at=timezone.now())
        Expense.objects.create(amount=20_000, reason="mua cờ", spent_at=date.today())
        r = self.c.get("/api/treasurer/overview").json()
        self.assertEqual(r["collected"], 50_000)
        self.assertEqual(r["spent"], 20_000)
        self.assertEqual(r["balance"], 30_000)
        self.assertEqual(r["member_count"], 2)  # treasurer + member
        self.assertTrue(any(m["collected"] == 50_000 for m in r["monthly"]))

    def test_overview_forbidden_for_member(self):
        c2 = Client()
        portal_login(c2, self.member)
        self.assertEqual(c2.get("/api/treasurer/overview").status_code, 401)


class MembersTests(TreasurerBase):
    def test_members_list_fields(self):
        r = self.c.get("/api/treasurer/members").json()
        m = next(x for x in r["members"] if x["email"] == "member@x.vn")
        self.assertTrue(m["transfer_code"].startswith("QUY"))
        self.assertEqual(m["role"], "member")
        self.assertTrue(m["is_active"])

    def test_role_is_managed_in_portal_and_lock_stays_here(self):
        r = self.post_json(f"/api/treasurer/members/{self.member.pk}/update", {"role": "treasurer"})
        self.assertEqual(r.status_code, 400)
        self.member.refresh_from_db()
        self.assertEqual(self.member.role, "member")

        self.post_json(f"/api/treasurer/members/{self.member.pk}/update", {"is_active": False})
        self.member.refresh_from_db()
        self.assertFalse(self.member.is_active)

    def test_cannot_modify_self(self):
        r = self.post_json(f"/api/treasurer/members/{self.treasurer.pk}/update", {"is_active": False})
        self.assertEqual(r.status_code, 400)

    def test_audit_logged(self):
        self.post_json(f"/api/treasurer/members/{self.member.pk}/update", {"is_active": False})
        self.assertTrue(AuditLog.objects.filter(action="member.update").exists())

    def test_sync_roster_from_portal(self):
        roster = [{"email": "Moi@X.vn", "name": "Pham Moi"}, {"email": "member@x.vn", "name": "Nguyen Van A2"},
                  {"email": "", "name": "Khong email"}]
        with mock.patch("apps.api.extra.fetch_portal_roster", return_value=roster):
            r = self.post_json("/api/treasurer/members/sync", {})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {"created": 1, "updated": 1, "total": 3})
        self.assertEqual(User.objects.get(email="moi@x.vn").role, "member")
        self.member.refresh_from_db()
        self.assertEqual(self.member.full_name, "Nguyen Van A2")
        self.assertTrue(AuditLog.objects.filter(action="member.sync").exists())

    def test_sync_reports_portal_failure(self):
        with mock.patch("apps.api.extra.fetch_portal_roster", side_effect=RuntimeError("401")):
            self.assertEqual(self.post_json("/api/treasurer/members/sync", {}).status_code, 502)


class PeriodTests(TreasurerBase):
    def test_new_period_refuses_past_due_date(self):
        r = self.post_json("/api/treasurer/periods", {
            "name": "Old", "amount": 50_000, "due_date": str(timezone.localdate() - timedelta(days=1)), "member_ids": None})
        self.assertEqual(r.status_code, 400)
        self.assertFalse(FeePeriod.objects.filter(name="Old").exists())

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_create_period_and_remind(self):
        r = self.post_json("/api/treasurer/periods", {
            "name": "Quỹ tháng 10", "amount": 50_000,
            "due_date": str(date.today() + timedelta(days=7)), "member_ids": None})
        self.assertEqual(r.status_code, 200, r.content)
        pid = r.json()["id"]
        # member_ids=None => mọi thành viên đang hoạt động, gồm cả thủ quỹ
        self.assertEqual(Invoice.objects.filter(period_id=pid).count(), 2)

        mail.outbox.clear()
        r2 = self.post_json(f"/api/treasurer/periods/{pid}/remind", {})
        self.assertEqual(r2.status_code, 200, r2.content)
        self.assertEqual(r2.json()["sent"], 2)
        self.assertEqual(len(mail.outbox), 2)

        # Throttle: gọi lại ngay bị từ chối
        r3 = self.post_json(f"/api/treasurer/periods/{pid}/remind", {})
        self.assertEqual(r3.status_code, 429)

    def test_update_period_reprices_pending_only(self):
        p = FeePeriod.objects.create(name="T10", amount=50_000, due_date=date.today())
        inv_paid = Invoice.objects.create(member=self.member, period=p, amount=50_000,
                                          status=Invoice.Status.PAID, paid_at=timezone.now())
        other = User.objects.create_user("other@x.vn", full_name="Le B")
        inv_pending = Invoice.objects.create(member=other, period=p, amount=50_000)
        self.post_json(f"/api/treasurer/periods/{p.pk}/update",
                       {"name": "T10 moi", "amount": 60_000, "due_date": str(date.today())})
        inv_paid.refresh_from_db()
        inv_pending.refresh_from_db()
        self.assertEqual(inv_paid.amount, 50_000)   # đã đóng giữ nguyên
        self.assertEqual(inv_pending.amount, 60_000)

    def test_delete_period_with_paid_forbidden(self):
        p = FeePeriod.objects.create(name="T10", amount=50_000, due_date=date.today())
        Invoice.objects.create(member=self.member, period=p, amount=50_000,
                               status=Invoice.Status.PAID, paid_at=timezone.now())
        r = self.post_json(f"/api/treasurer/periods/{p.pk}/delete", {})
        self.assertEqual(r.status_code, 400)
        self.assertTrue(FeePeriod.objects.filter(pk=p.pk).exists())

    def test_csv_export(self):
        p = FeePeriod.objects.create(name="T10", amount=50_000, due_date=date.today())
        Invoice.objects.create(member=self.member, period=p, amount=50_000)
        r = self.c.get(f"/api/treasurer/periods/{p.pk}/csv")
        self.assertEqual(r.status_code, 200)
        self.assertIn("Nguyen Van A", r.content.decode("utf-8"))


class ExpenseTests(TreasurerBase):
    def test_create_list_delete(self):
        r = self.post_json("/api/treasurer/expenses", {
            "amount": 120_000, "reason": "mua đồng hồ", "spent_at": str(date.today())})
        self.assertEqual(r.status_code, 200, r.content)
        eid = r.json()["id"]

        lst = self.c.get("/api/treasurer/expenses").json()
        self.assertEqual(lst["summary"]["spent"], 120_000)

        self.post_json(f"/api/treasurer/expenses/{eid}/delete", {})
        self.assertFalse(Expense.objects.filter(pk=eid).exists())
        self.assertTrue(AuditLog.objects.filter(action="expense.delete").exists())

    def test_zero_amount_rejected(self):
        r = self.post_json("/api/treasurer/expenses", {
            "amount": 0, "reason": "x", "spent_at": str(date.today())})
        self.assertEqual(r.status_code, 400)


class TransactionTests(TreasurerBase):
    def setUp(self):
        super().setUp()
        self.period = FeePeriod.objects.create(name="T10", amount=50_000, due_date=date.today())
        self.invoice = Invoice.objects.create(member=self.member, period=self.period, amount=50_000)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_auto_match_by_transfer_code(self):
        tx, created = record_transaction(
            dedupe_key="sepay-1", amount=50_000,
            content=f"chuyen tien {self.member.transfer_code} cho quy",
            occurred_at=timezone.now(), source=BankTransaction.Source.SEPAY)
        self.assertTrue(created)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, Invoice.Status.PAID)
        self.assertEqual(tx.status, BankTransaction.Status.MATCHED)

    def test_dedupe_same_key(self):
        t1, c1 = record_transaction(dedupe_key="sepay-9", amount=1_000, content="QUYABC123",
                                    occurred_at=timezone.now(), source=BankTransaction.Source.SEPAY)
        t2, c2 = record_transaction(dedupe_key="sepay-9", amount=1_000, content="QUYABC123",
                                    occurred_at=timezone.now(), source=BankTransaction.Source.SEPAY)
        self.assertTrue(c1)
        self.assertFalse(c2)
        self.assertEqual(t1.pk, t2.pk)

    def test_assign_and_history(self):
        tx, _ = record_transaction(dedupe_key="fp-1", amount=60_000, content="khong co ma",
                                   occurred_at=timezone.now(), source=BankTransaction.Source.STATEMENT)
        self.assertEqual(tx.status, BankTransaction.Status.UNMATCHED)

        r = self.post_json(f"/api/treasurer/transactions/{tx.pk}/assign", {"invoice_id": self.invoice.pk})
        self.assertEqual(r.status_code, 200, r.content)
        tx.refresh_from_db()
        self.assertEqual(tx.status, BankTransaction.Status.MATCHED)
        self.assertIn("Overpaid", tx.note)

        hist = self.c.get("/api/treasurer/transactions/history?status=matched").json()
        self.assertEqual(len(hist["items"]), 1)
        self.assertEqual(hist["items"][0]["period"], "T10")

        q = self.c.get("/api/treasurer/transactions/history?q=khong+co+ma").json()
        self.assertEqual(len(q["items"]), 1)

    def test_ignore(self):
        tx, _ = record_transaction(dedupe_key="fp-2", amount=99_000, content="roi rac",
                                   occurred_at=timezone.now(), source=BankTransaction.Source.EMAIL)
        self.post_json(f"/api/treasurer/transactions/{tx.pk}/ignore", {})
        tx.refresh_from_db()
        self.assertEqual(tx.status, BankTransaction.Status.IGNORED)

    def test_cash_mark_paid(self):
        r = self.post_json(f"/api/treasurer/invoices/{self.invoice.pk}/cash", {})
        self.assertEqual(r.status_code, 200, r.content)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, Invoice.Status.PAID)


@override_settings(SEPAY_WEBHOOK_SECRET="test-key-123", EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class SepayWebhookTests(TestCase):
    def setUp(self):
        self.c = Client()

    def _payload(self, amount=50_000, tx_id=1, content="nap tien", kind="in", code=None):
        return {
            "id": tx_id, "gateway": "Vietcombank",
            "transactionDate": timezone.localtime().strftime("%Y-%m-%d %H:%M:%S"),
            "accountNumber": "000", "subAccount": "", "code": code, "content": content,
            "transferType": kind, "description": content, "transferAmount": amount,
            "accumulated": 0, "referenceCode": f"REF{tx_id}",
        }

    def _signed(self, payload, key="test-key-123", stamp=None, tamper=False):
        body = json.dumps(payload).encode()
        stamp = str(int(time.time()) if stamp is None else stamp)
        sig = hmac.new(key.encode(), stamp.encode() + b"." + body, hashlib.sha256).hexdigest()
        return self.c.post("/api/webhooks/sepay", data=body + (b" " if tamper else b""), content_type="application/json",
                           HTTP_X_SEPAY_TIMESTAMP=stamp, HTTP_X_SEPAY_SIGNATURE=f"sha256={sig}")

    def _apikey(self, payload, key="test-key-123"):
        return self.c.post("/api/webhooks/sepay", data=json.dumps(payload), content_type="application/json",
                           HTTP_AUTHORIZATION=f"Apikey {key}")

    def test_hmac_signature_creates_tx(self):
        r = self._signed(self._payload(tx_id=777))
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json(), {"success": True})
        tx = BankTransaction.objects.get(dedupe_key="sepay-777")
        self.assertEqual(tx.source, BankTransaction.Source.SEPAY)

    def test_api_key_creates_tx(self):
        r = self._apikey(self._payload(tx_id=781))
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(BankTransaction.objects.filter(dedupe_key="sepay-781").exists())

    def test_bad_credentials_401(self):
        for r in (self._signed(self._payload(tx_id=778), key="sai-key"),
                  self._signed(self._payload(tx_id=778), tamper=True),
                  self._signed(self._payload(tx_id=778), stamp=int(time.time()) - 301),
                  self._apikey(self._payload(tx_id=778), key="sai-key"),
                  self.c.post("/api/webhooks/sepay", data=json.dumps(self._payload(tx_id=778)), content_type="application/json")):
            self.assertEqual(r.status_code, 401)
        self.assertFalse(BankTransaction.objects.filter(dedupe_key="sepay-778").exists())

    @override_settings(SEPAY_WEBHOOK_SECRET="")
    def test_unconfigured_503(self):
        self.assertEqual(self._apikey(self._payload(tx_id=782), key="").status_code, 503)

    def test_not_an_object_400(self):
        r = self._signed([self._payload()])
        self.assertEqual(r.status_code, 400)

    def test_out_becomes_outflow(self):
        r = self._signed(self._payload(amount=200_000, tx_id=779, kind="out"))
        self.assertEqual(r.status_code, 200)
        o = BankOutflow.objects.get(dedupe_key="sepay-779")
        self.assertEqual(o.amount, 200_000)
        self.assertFalse(BankTransaction.objects.filter(dedupe_key="sepay-779").exists())

    def test_duplicate_webhook_idempotent(self):
        p = self._payload(tx_id=780)
        self._signed(p)
        r2 = self._signed(p)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(BankTransaction.objects.filter(dedupe_key="sepay-780").count(), 1)

    def test_code_kept_when_bank_drops_it(self):
        self._signed(self._payload(tx_id=783, content="chuyen tien", code="QUYABC123"))
        self.assertIn("QUYABC123", BankTransaction.objects.get(dedupe_key="sepay-783").content)


class AuditListTests(TreasurerBase):
    def test_list(self):
        AuditLog.objects.create(user=self.treasurer, action="period.create", detail="period=1")
        r = self.c.get("/api/treasurer/audit").json()
        self.assertEqual(len(r["items"]), 1)
        self.assertEqual(r["items"][0]["user"], "Tran Thu Quy")
