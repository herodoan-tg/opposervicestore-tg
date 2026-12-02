# OPPO Experience & Service Store Tiền Giang — Sales & Inventory Dashboard

Dashboard quản trị bán hàng, điểm KPI, tồn kho và hiệu suất nhân viên. Dữ liệu giao dịch được quản lý từ hai nguồn độc lập: **Center SO** và **GCSM SO**.

## Khu vực chính

1. **Tổng quan điều hành** — tổng điểm, Target, tiến độ theo nhóm hàng, cảnh báo quản lý, tồn kho và đánh giá nhân viên.
2. **Phân tích bán hàng** — sản lượng, doanh thu bán lẻ, điểm theo sản phẩm/model, nhân viên và thời gian.
3. **Đối soát đơn hàng** — tra cứu giao dịch từ Center SO và GCSM SO.
4. **Tiện ích khuyến mãi** — tra cứu chương trình khuyến mãi đang áp dụng.
5. **Quản lý dữ liệu** — Target, báo cáo Zalo và báo cáo ngày.

## Quy tắc dữ liệu

- **Center SO:** chỉ tính đơn xuất bán có trạng thái hiệu lực.
- **GCSM SO:** chỉ tính đơn có trạng thái `Completed`; điểm được xác định theo `Rule.csv`.
- **KPI cửa hàng:** không bị thay đổi khi chọn lọc một nhân viên. Bộ lọc nhân viên chỉ áp dụng cho các bảng phân tích chi tiết.
- **Doanh thu:** ưu tiên doanh thu bán lẻ của Center SO và giá bán lẻ của GCSM SO; không cộng lẫn với số phải thu.
- **Tồn kho:** lấy từ `Tồn kho Center.csv` và `Tồn kho trên 60 day.csv`; doanh số đối chiếu dùng cả hai nguồn giao dịch hợp lệ. Việc ghép model dựa trên tên sản phẩm đã chuẩn hóa, vì vậy các tên không tương đồng vẫn cần được rà soát.
- **Upload:** sử dụng hai ô riêng biệt cho Center SO và GCSM SO. Không dùng file Tổng Hợp Sale cũ để tránh ghi đè chéo dữ liệu.

## Đồng bộ và phân quyền

Website dùng Supabase để chia sẻ trạng thái dashboard giữa các thiết bị:

- Bảng `dashboard_state`: lưu dữ liệu Center SO, GCSM SO, Target và thời điểm cập nhật.
- Bảng `dashboard_profiles`: xác định quyền `admin` hoặc `member`.
- **Admin:** được upload hai nguồn dữ liệu và điều chỉnh Target.
- **Member / khách xem:** chỉ xem, lọc và xuất báo cáo; không được upload hoặc thay đổi Target.
- RLS trên Supabase là lớp bảo vệ cuối cùng; việc ẩn/khóa nút trên giao diện không thay thế chính sách RLS.

Ứng dụng dùng Supabase Publishable Key ở phía trình duyệt. Không đưa Service Role Key vào mã nguồn công khai.

## Triển khai

Website được host trên GitHub Pages từ nhánh `main`:

https://herodoan-tg.github.io/opposervicestore-tg/

Sau khi cập nhật mã nguồn, GitHub Pages cần một khoảng thời gian để publish. Nếu trình duyệt còn hiển thị phiên bản cũ, hãy tải lại cứng bằng `Ctrl + F5`.

## Lưu ý vận hành

- Cần đăng nhập để xác định vai trò tài khoản. Tài khoản phải có `role = admin` trong `dashboard_profiles` mới được upload và chỉnh Target.
- Nếu chưa có bản ghi `dashboard_state` với `id = main`, Admin đầu tiên có thể khởi tạo trạng thái chung bằng dữ liệu dashboard hiện tại.
- Dữ liệu tồn kho hiện là CSV tĩnh trên GitHub; cần cập nhật file tồn kho trên repository khi có báo cáo mới.
