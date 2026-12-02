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
- **Tồn kho:** lấy từ `Tồn kho Center.csv` và `Tồn kho trên 60 day.csv`; doanh số đối chiếu dùng cả hai nguồn giao dịch hợp lệ.
- **Upload:** sử dụng hai ô riêng biệt cho Center SO và GCSM SO. Mỗi lần upload sẽ thay thế dữ liệu của đúng nguồn đó, không ghi đè nguồn còn lại.

## Đồng bộ dữ liệu công khai

- Không yêu cầu đăng nhập, không có vai trò Admin / Member.
- Mọi người truy cập website đều có thể upload hai file Center SO và GCSM SO, điều chỉnh Target và theo dõi dữ liệu chung.
- Dữ liệu và Target được lưu trên Supabase; các thiết bị đang mở website nhận cập nhật realtime.
- Bất kỳ người dùng nào cũng có thể cập nhật hoặc ghi đè dữ liệu chung. Chỉ chia sẻ website với những người được phép thao tác dữ liệu.
- Quyền đọc/ghi công khai được giới hạn ở bảng `dashboard_state`; không đưa Service Role Key vào mã nguồn công khai.

## Thiết lập Supabase một lần

Sau khi bật chế độ upload công khai, cần chạy SQL cấp quyền cho `anon` và `authenticated` trên bảng `dashboard_state` trong Supabase SQL Editor:

```sql
GRANT SELECT, INSERT, UPDATE ON TABLE public.dashboard_state TO anon, authenticated;

CREATE POLICY "dashboard_state_public_read"
ON public.dashboard_state
FOR SELECT
TO anon, authenticated
USING (true);

CREATE POLICY "dashboard_state_public_insert"
ON public.dashboard_state
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

CREATE POLICY "dashboard_state_public_update"
ON public.dashboard_state
FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);
```

Các policy trên cho phép khách truy cập đọc và ghi dòng trạng thái dashboard có RLS bật. Không cấp quyền DELETE. Nếu project đã có policy cùng tên, không chạy tạo trùng; kiểm tra và cập nhật policy hiện hữu.

## Triển khai

Website được host trên GitHub Pages từ nhánh `main`:

https://herodoan-tg.github.io/opposervicestore-tg/

Sau khi cập nhật mã nguồn, GitHub Pages cần một khoảng thời gian để publish. Nếu trình duyệt còn hiển thị phiên bản cũ, hãy tải lại cứng bằng `Ctrl + F5`.

## Lưu ý vận hành

- Nếu chưa có dòng `dashboard_state.id = 'main'`, lần upload đầu tiên sẽ tạo dữ liệu chung.
- Dữ liệu tồn kho hiện là CSV tĩnh trên GitHub; cần cập nhật file tồn kho trên repository khi có báo cáo mới.
