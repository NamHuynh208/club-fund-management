import json, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone

token = os.environ["PAY2S_WEBHOOK_TOKEN"]
host = os.environ["DJANGO_ALLOWED_HOSTS"].split(",")[0].strip()
content = sys.argv[1] if len(sys.argv) > 1 else "test khong co ma"
amount = int(sys.argv[2]) if len(sys.argv) > 2 else 50000
tx_id = int(sys.argv[3]) if len(sys.argv) > 3 else int(time.time())
kind = "OUT" if amount < 0 else "IN"

now_vn = datetime.now(timezone(timedelta(hours=7))).strftime("%Y-%m-%d %H:%M:%S")
payload = {"transactions": [{
    "id": tx_id, "gateway": "ACB", "transactionDate": now_vn,
    "transactionNumber": f"TEST{tx_id}", "accountNumber": "000",
    "content": content, "transferType": kind, "transferAmount": abs(amount),
    "checksum": ""}]}

req = urllib.request.Request(
    "http://localhost:8000/api/webhooks/pay2s",
    data=json.dumps(payload).encode(), method="POST",
    headers={"Content-Type": "application/json", "Host": host,
             "X-Forwarded-Proto": "https", "Authorization": f"Bearer {token}"})
try:
    r = urllib.request.urlopen(req, timeout=10)
    print(r.status, r.read().decode())
except urllib.error.HTTPError as e:
    print(e.code, e.read().decode())
