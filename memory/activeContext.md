> Cập nhật: 2026-12-06

- Vừa thay Pay2S bằng SePay cho đối soát ngân hàng.
  - Endpoint: `POST /api/webhooks/sepay` (`backend/apps/api/sepay.py`), một giao dịch mỗi request.
  - Xác thực bằng một khóa `SEPAY_WEBHOOK_SECRET`: HMAC-SHA256 (`X-SePay-Timestamp` + `X-SePay-Signature`, ký `"<timestamp>.<body thô>"`, lệch tối đa 300 s) hoặc `Authorization: Apikey <khóa>`.
  - `transferType` in/out (chữ thường); trường `code` (mã SePay nhận diện) được thêm vào nội dung nếu ngân hàng làm mất.
  - dedupe_key = `sepay-{id}`; Source mới `sepay` (giữ `pay2s`, `casso` cho dữ liệu cũ), migration 0006.
  - Thử: `send_sepay_test.py` (ký HMAC). Trả `{"success": true}`.
