> Cập nhật: 2026-11-27

- Vừa thay Casso bằng Pay2S cho đối soát ngân hàng.
  - Endpoint: `POST /api/webhooks/pay2s` (`backend/apps/api/pay2s.py`), xác thực `Authorization: Bearer <PAY2S_WEBHOOK_TOKEN>`.
  - Body: `{"transactions":[{id, transactionDate, content, transferType IN/OUT, transferAmount, ...}]}`; trả `{"success": true}`.
  - dedupe_key = `pay2s-{id}`; Source mới `pay2s` (giữ `casso` cho dữ liệu cũ), migration 0004.
- Chưa làm: kiểm tra trường `checksum` của Pay2S (docs không nêu công thức).

- 2026-11-27: Đăng nhập chuyển sang Portal CLB (SSO), chưa commit.
  - `backend/apps/accounts/portal_sso.py`: middleware chuyển cookie `uscc_session` sang Portal `/api/v1/session`, tự tạo/khớp user theo email, role thủ quỹ = quyền `fund:manage` hoặc Root (cache 30 s).
  - Bỏ magic link, form login/đăng ký, duyệt đơn đăng ký; `/api/auth/config` trả URL login/logout Portal; `POST /api/treasurer/members/sync` kéo danh sách từ Portal `/api/v1/club-members` (PORTAL_API_KEY).
  - Đổi vai trò trong Quỹ bị từ chối (400); khóa/mở vẫn ở Quỹ. Model LoginToken/RegistrationRequest còn giữ (chưa xóa migration).
  - Dev phải mở http://quy.localtest.me:5173 (Portal ở :3000) để có cookie chung. 34 test backend OK.
