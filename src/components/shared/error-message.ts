import type { ErrorCode } from "@/lib/domain";

const MESSAGES: Record<ErrorCode, string> = {
  invalid_input: "Thông tin chưa hợp lệ, bạn kiểm tra lại nhé.",
  unauthenticated: "Phiên đăng nhập đã hết hạn, bạn đăng nhập lại nhé.",
  invalid_credentials: "Email hoặc mật khẩu chưa đúng.",
  not_found: "Không tìm thấy dữ liệu này.",
  already_saved:
    "Lần lưu trước đã được ghi lại với thông tin cũ. Bạn xem trong Giao dịch, hoặc bấm Lưu lần nữa để tạo khoản mới.",
  bill_already_paid: "Hóa đơn này đã được trả cho tháng đó rồi.",
  month_already_closed: "Tháng này đã đóng. Mở lại tháng nếu bạn cần sửa.",
  month_changed: "Số liệu vừa thay đổi, bạn xem lại rồi đóng tháng nhé.",
  previous_month_open: "Bạn cần đóng tháng trước đó trước.",
  next_month_closed: "Tháng sau đã đóng nên không mở lại được tháng này.",
  pending_transactions: "Còn khoản chi chưa chọn danh mục trong tháng này.",
  unexpected: "Có lỗi xảy ra, bạn thử lại nhé.",
};

/** Vietnamese message for an error code returned by a server action. */
export function errorMessage(code: ErrorCode): string {
  return MESSAGES[code];
}
