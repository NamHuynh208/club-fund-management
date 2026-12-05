"""Gửi một webhook SePay giả (có chữ ký HMAC) tới backend đang chạy, để thử khóa SEPAY_WEBHOOK_SECRET.

python send_sepay_test.py "<nội dung>" <số tiền, âm = tiền ra> <id>
"""
import hashlib, hmac, json, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone

secret = os.environ["SEPAY_WEBHOOK_SECRET"]
host = (os.environ.get("ALLOWED_HOSTS") or os.environ.get("DJANGO_ALLOWED_HOSTS") or "localhost").split(",")[0].strip()
content = sys.argv[1] if len(sys.argv) > 1 else "test khong co ma"
amount = int(sys.argv[2]) if len(sys.argv) > 2 else 50000
tx_id = int(sys.argv[3]) if len(sys.argv) > 3 else int(time.time())

now_vn = datetime.now(timezone(timedelta(hours=7))).strftime("%Y-%m-%d %H:%M:%S")
body = json.dumps({
    "id": tx_id, "gateway": "ACB", "transactionDate": now_vn, "accountNumber": "000", "subAccount": "",
    "code": None, "content": content, "transferType": "out" if amount < 0 else "in", "description": content,
    "transferAmount": abs(amount), "accumulated": 0, "referenceCode": f"TEST{tx_id}"}).encode()
stamp = str(int(time.time()))
signature = hmac.new(secret.encode(), stamp.encode() + b"." + body, hashlib.sha256).hexdigest()

req = urllib.request.Request(
    "http://localhost:8000/api/webhooks/sepay", data=body, method="POST",
    headers={"Content-Type": "application/json", "Host": host, "X-Forwarded-Proto": "https",
             "X-SePay-Timestamp": stamp, "X-SePay-Signature": f"sha256={signature}"})
try:
    r = urllib.request.urlopen(req, timeout=10)
    print(r.status, r.read().decode())
except urllib.error.HTTPError as e:
    print(e.code, e.read().decode())
