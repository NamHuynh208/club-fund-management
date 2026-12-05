> Cập nhật: 2026-12-06

- `backend/`: Django 5 + django-ninja + PostgreSQL 16. Apps: accounts, api, funds, payments.
- `frontend/`: React 19 + Vite + Tailwind 4 + TypeScript.
- Tiền vào: ngân hàng → SePay webhook → `record_transaction` khớp hóa đơn theo mã QUYxxxxxx.
- Tiền ra (OUT) lưu vào `BankOutflow`. Phương án dự phòng: đọc email biến động qua IMAP.
- Triển khai: Docker Compose (`docker-compose.prod.yml`), Caddy; xem `DEPLOY.md`.
