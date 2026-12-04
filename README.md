# T7shop

Web thương mại điện tử nhiều người bán (giao diện tham khảo Amazon), xây dựng theo mô hình **MVC** với Node.js + Express + EJS + MongoDB.

Hệ thống gồm **5 web server** chạy sau **Nginx load balancer** và **MongoDB replica set** (1 máy chính + 1 máy sao lưu dự phòng + 1 arbiter), tất cả chạy bằng Docker Compose.

```
Trình duyệt ─▶ Nginx :8088 ─▶ web1 · web2 · web3 · web4 · web5 ─▶ mongo1 (primary) ⇄ mongo2 (secondary) + arbiter
```

Thiết kế chi tiết (kiến trúc, mô hình dữ liệu, routes, quy tắc nghiệp vụ) nằm trong [CLAUDE.md](CLAUDE.md).

---

## 1. Yêu cầu

| Phần mềm | Phiên bản | Ghi chú |
|---|---|---|
| Docker Desktop (hoặc Docker Engine) | 24 trở lên | Có sẵn `docker compose` v2 |
| RAM trống | khoảng 2 GB | 11 container |
| Cổng trống | `8088`, `27018`, `27019` | Web và 2 máy DB; cổng web đổi được, xem mục 6 |

Không cần cài Node.js hay MongoDB trên máy: mọi thứ chạy trong container. MongoDB đang cài sẵn trên máy (nếu có, cổng 27017) không bị ảnh hưởng, vì DB của T7shop dùng cổng **27018** và **27019**.

## 2. Chạy lần đầu

**Bước 1: tải mã nguồn**

```bash
git clone https://github.com/CrissVinh/projectSAD.git
cd projectSAD
```

Repo đã có sẵn file cấu hình `.env`, không cần tạo thêm. Nếu muốn, bạn có thể đổi `SESSION_SECRET` trong `.env` thành chuỗi ngẫu nhiên khác (tạo bằng `openssl rand -hex 32`).

**Bước 2: build và khởi động toàn bộ hệ thống**

```bash
docker compose up -d --build
```

Lần đầu mất vài phút để tải image `mongo`, `nginx`, `node` và cài thư viện. Thứ tự khởi động diễn ra tự động:
1. 3 container MongoDB khởi động.
2. `mongo-init` thiết lập replica set rồi tự thoát. Trạng thái `Exited (0)` là bình thường.
3. 5 web server khởi động và đợi đến khi `healthy`.
4. Nginx khởi động.

Kiểm tra bằng `docker compose ps`: `web1` đến `web5` phải ở trạng thái `Up (healthy)` thì mới làm bước 3.

**Bước 3: nạp dữ liệu**

Chọn **một** trong hai cách:

*Cách A (khuyên dùng): khôi phục dữ liệu đã export trong repo.* Cách này cho đúng dữ liệu của nhóm, gồm DB và ảnh sản phẩm.

```bash
bash database/restore.sh
```

*Cách B: tạo dữ liệu mẫu mới bằng script seed.*

```bash
docker compose exec web1 npm run seed
```

Cả hai cách đều tạo tài khoản mẫu (mục 3), 6 danh mục và 24 sản phẩm kèm ảnh.

> Trên Windows, chạy `bash database/restore.sh` trong **Git Bash** hoặc **WSL**.

**Bước 4: mở trình duyệt**

👉 **http://localhost:8088**

## 3. Tài khoản mẫu

| Vai trò | Email | Mật khẩu | Trang chính |
|---|---|---|---|
| Admin | `admin@t7shop.vn` | `admin123` | `/admin/users` |
| Chủ shop | `seller1@t7shop.vn`, `seller2@t7shop.vn`, `seller3@t7shop.vn` | `seller123` | `/seller` |
| Người mua | `buyer@t7shop.vn` | `buyer123` | `/` |

Bạn cũng có thể tự đăng ký tài khoản mới tại `/register`, chọn "Mua hàng" hoặc "Bán hàng". Tài khoản admin chỉ được tạo qua seed.

**Thanh toán chuyển khoản (VietQR + SePay), tiền thật vào tài khoản ngân hàng của bạn:** xem mục 2.1. Chưa cấu hình thì lúc đặt hàng chỉ có COD.

### 2.1 Bật thanh toán chuyển khoản VietQR (tùy chọn)

1. Đăng ký [SePay](https://my.sepay.vn), liên kết tài khoản ngân hàng nhận tiền.
2. Trên SePay: **Cấu hình Công ty → Cấu hình chung → Cấu trúc mã thanh toán**, thêm tiền tố `T7`, hậu tố **Số nguyên**, độ dài 8–8.
3. Tạo API Token: **Cấu hình Công ty → API Access → + Thêm API**.
4. Tạo file cấu hình bí mật (file này **không** được commit):
   ```bash
   cp .env.secret.example .env.secret
   ```
   Điền `VIETQR_BANK`, `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME`, `SEPAY_API_TOKEN`.
5. Chạy `docker compose up -d`. Lúc đặt hàng sẽ có thêm lựa chọn **Chuyển khoản ngân hàng (VietQR)**.

Người mua quét mã bằng app ngân hàng (hoặc MoMo, ZaloPay). Trang thanh toán tự kiểm tra mỗi 5 giây: nhận đủ tiền thì đơn chuyển sang "Đã thanh toán". Chuyển thiếu thì trang báo số còn thiếu.

Chủ shop hủy một đơn đã chuyển khoản thì đơn chuyển sang "Chờ hoàn tiền". Admin chuyển trả tiền bằng app ngân hàng, rồi bấm **Đã hoàn tiền** ở trang `/admin/refunds`.

> **Webhook (tùy chọn, khi có domain thật hoặc ngrok):** đặt `SEPAY_WEBHOOK_KEY` trong `.env.secret` (ví dụ `openssl rand -hex 24`). Trên SePay, tạo webhook trỏ tới `https://<domain>/payment/sepay/webhook`, kiểu xác thực **API Key**, dán đúng key đó. Khi đó tiền về được xác nhận ngay, kể cả lúc người mua đã đóng trang.
>
> **Bảo mật:** `SEPAY_API_TOKEN` đọc được toàn bộ giao dịch của tài khoản ngân hàng. Không đưa nó vào `.env` hay commit lên GitHub.

## 4. Kiểm tra hệ thống đang chạy

```bash
docker compose ps
```

Kết quả mong đợi: `mongo1`, `mongo2`, `mongo-arbiter`, `nginx` ở trạng thái `Up`; `web1` đến `web5` ở trạng thái `Up (healthy)`.

Xem trạng thái replica set:

```bash
docker compose exec mongo1 mongosh --quiet --eval "rs.status().members.forEach(m => print(m.name, m.stateStr))"
```

Kết quả mong đợi: `mongo1 PRIMARY`, `mongo2 SECONDARY`, `mongo-arbiter ARBITER`.

### Xem dữ liệu bằng MongoDB Compass

Trong Compass, chọn **New connection** rồi dán một trong hai chuỗi kết nối sau:

| Kết nối | Chuỗi kết nối | Ghi chú |
|---|---|---|
| `mongo1` (máy chính) | `mongodb://localhost:27018/?directConnection=true` | Đọc và ghi được |
| `mongo2` (máy sao lưu) | `mongodb://localhost:27019/?directConnection=true&readPreference=secondaryPreferred` | Chỉ đọc; dữ liệu tự sao chép từ `mongo1` |

Dữ liệu nằm trong database **`t7shop`**.

> **Bắt buộc có `directConnection=true`.** Thiếu tham số này, Compass sẽ cố kết nối tới các tên `mongo1`, `mongo2` (chỉ tồn tại bên trong Docker) và báo lỗi timeout.
>
> `localhost:27017` là MongoDB cài sẵn trên máy, **không phải** DB của T7shop.

## 5. Demo cân bằng tải và dự phòng

Mỗi response có header `X-Served-By` cho biết web server nào đã xử lý. Footer của trang web cũng hiển thị tên server này.

**Cân bằng tải: request được chia đều cho 5 server**

```bash
for i in $(seq 10); do curl -s -D - -o /dev/null localhost:8088/health | grep -i x-served-by; done
```

**Một số web server bị sập: các server còn lại vẫn phục vụ**

```bash
docker compose stop web2 web3
for i in $(seq 10); do curl -s -D - -o /dev/null localhost:8088/health | grep -i x-served-by; done   # chỉ còn web1, web4, web5
docker compose start web2 web3
```

Người dùng đang đăng nhập không bị đăng xuất, vì session lưu trong MongoDB chứ không nằm trên từng server.

**DB chính bị sập: DB dự phòng tự lên thay**

```bash
docker compose stop mongo1
# đợi khoảng 10 giây, rồi kiểm tra: mongo2 đã thành PRIMARY
docker compose exec mongo2 mongosh --quiet --eval "rs.status().members.forEach(m => print(m.name, m.stateStr))"
```

Lúc này vẫn đăng nhập, đặt hàng và thêm sản phẩm bình thường trên web. Sau đó bật lại `mongo1`:

```bash
docker compose start mongo1
```

`mongo1` tự đồng bộ phần dữ liệu đã ghi trong lúc nó sập, rồi lấy lại vai trò primary.

## 6. Lệnh thường dùng

| Việc cần làm | Lệnh |
|---|---|
| Dừng hệ thống (giữ dữ liệu) | `docker compose down` |
| Chạy lại | `docker compose up -d` |
| Build lại sau khi sửa code trong `app/` | `docker compose up -d --build` |
| Xem log một web server | `docker compose logs -f web1` |
| Xem log tất cả web server | `docker compose logs -f web1 web2 web3 web4 web5` |
| Xóa sạch và tạo lại dữ liệu mẫu | `docker compose exec web1 npm run seed:reset` |
| Khôi phục dữ liệu từ bản export trong repo | `bash database/restore.sh` |
| Export dữ liệu hiện tại vào repo (để commit) | `bash database/export.sh` |
| Vào MongoDB shell | `docker compose exec mongo1 mongosh t7shop` |
| Xóa **toàn bộ** dữ liệu, ảnh và session | `docker compose down -v` |
| Đổi cổng truy cập | Sửa `LB_PORT` trong `.env`, rồi chạy `docker compose up -d` |

## 7. Xử lý sự cố

**`Bind for 0.0.0.0:8088 failed: port is already allocated`**
Cổng 8088 đang bị chương trình khác dùng. Đổi `LB_PORT` trong `.env` (ví dụ `8090`), rồi chạy lại `docker compose up -d`.
Nếu lỗi báo cổng `27018` hoặc `27019`, hãy đổi số cổng bên trái trong phần `ports` của `mongo1`/`mongo2` trong `docker-compose.yml`.

**Compass không thấy dữ liệu T7shop, hoặc báo timeout**
Kiểm tra lại: bạn phải kết nối tới cổng `27018` (không phải `27017`), và chuỗi kết nối phải có `directConnection=true`. Xem mục 4.

**`env file .env not found`**
Thiếu file `.env`. Chạy `cp .env.example .env`.

**Web server không lên `healthy`, hoặc Nginx không khởi động**
Xem log của `mongo-init` và `web1`:
```bash
docker compose logs mongo-init
docker compose logs web1
```
Nếu `mongo-init` chưa in ra `Replica set sẵn sàng.`, hãy chạy `docker compose up -d` thêm một lần nữa.

**Trang báo lỗi hoặc dữ liệu bị lẫn lộn sau khi thử nghiệm nhiều**
Chạy `docker compose exec web1 npm run seed:reset` để đưa dữ liệu về trạng thái ban đầu.

**Muốn làm lại từ đầu hoàn toàn**
```bash
docker compose down -v
docker compose up -d --build
bash database/restore.sh
```

**`restore.sh` báo lỗi kết nối**
Các web server và MongoDB chưa khởi động xong. Đợi `docker compose ps` báo `web1` là `healthy` rồi chạy lại.

## 8. Cấu trúc thư mục

```
├── docker-compose.yml        # 5 web + nginx + 3 mongo + mongo-init
├── .env                      # biến môi trường (đã có sẵn)
├── .env.example              # mẫu biến môi trường
├── .env.secret.example       # mẫu thông tin ngân hàng + SePay (bản thật .env.secret không commit)
├── database/                 # dữ liệu export
│   ├── dump/t7shop.archive.gz   # bản sao DB (mongodump)
│   ├── uploads/              # ảnh sản phẩm
│   ├── export.sh             # xuất dữ liệu hiện tại ra đây
│   └── restore.sh            # nạp dữ liệu từ đây vào Docker
├── docker/
│   ├── nginx/nginx.conf      # cấu hình load balancer
│   └── mongo/init-replica.sh # khởi tạo replica set rs0
└── app/                      # ứng dụng Node.js (1 image dùng cho cả 5 web server)
    ├── models/               # M: MODEL, dữ liệu + quy tắc nghiệp vụ
    ├── views/                # V: VIEW, template EJS, chia theo đối tượng
    │   ├── auth/  home/  products/  cart/  orders/  payments/
    │   ├── dashboard/  users/  categories/  refunds/
    │   └── layouts/  partials/  errors/   (phần dùng chung)
    ├── controllers/          # C: CONTROLLER, 1 file cho mỗi đối tượng
    │   ├── AuthController.js  HomeController.js  ProductController.js
    │   ├── CartController.js  OrderController.js  PaymentController.js
    │   └── DashboardController.js  UserController.js  CategoryController.js  RefundController.js
    ├── routes/               # ánh xạ URL tới controller
    ├── core/                 # phụ trợ: config, middlewares, validators, utils, services (SePay)
    ├── database/seed.js      # dữ liệu mẫu
    ├── public/               # CSS, JS, ảnh tĩnh
    ├── app.js                # cấu hình Express
    └── server.js             # điểm khởi động
```

## 9. Chức năng

**Người mua:** đăng ký và đăng nhập; tìm kiếm, lọc theo danh mục, sắp xếp; xem chi tiết sản phẩm; quản lý giỏ hàng; đặt hàng (giỏ có hàng của nhiều shop thì tự tách thành nhiều đơn); thanh toán COD hoặc chuyển khoản VietQR (SePay tự xác nhận); theo dõi và hủy đơn.

**Chủ shop:** xem trang tổng quan (thống kê đơn, doanh thu); thêm, sửa, xóa sản phẩm và upload tối đa 5 ảnh mỗi sản phẩm; xử lý đơn theo thứ tự chờ xác nhận → đã xác nhận → đang giao → đã giao.

**Admin:** khóa và mở khóa tài khoản; ẩn và hiện sản phẩm vi phạm; quản lý danh mục; xác nhận hoàn tiền cho đơn chuyển khoản bị hủy.
