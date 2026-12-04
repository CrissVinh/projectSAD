# CLAUDE.md — T7shop

Tài liệu định hướng cho dự án **T7shop**: web thương mại điện tử (marketplace nhiều người bán, UX/UI tham khảo Amazon).
Claude và mọi thành viên đọc file này trước khi viết code.

> **Nguyên tắc làm việc:** Nếu yêu cầu nào chưa rõ hoặc mơ hồ, **hỏi lại trước, không tự đoán rồi làm**.
> Chỉ làm các chức năng cốt lõi đã liệt kê bên dưới, không thêm tính năng ngoài phạm vi (vận chuyển, khuyến mãi, chat… để giai đoạn sau).

---

## 1. Tổng quan

- **Tên dự án:** T7shop — ứng dụng thương mại điện tử bán hàng trực tuyến.
- **Mục tiêu:** Người bán nhỏ (cá nhân, hộ kinh doanh) đăng và quản lý sản phẩm, nhận đơn trên cùng một nền tảng; người mua tìm kiếm, đặt hàng, thanh toán và theo dõi đơn hàng ở một chỗ.
- **Mô hình:** Marketplace — nhiều chủ shop, mỗi chủ shop có một shop riêng.

## 2. Vai trò & chức năng (chỉ chức năng chính)

### Người mua (`buyer`)
- Đăng ký / đăng nhập / đăng xuất.
- Xem trang chủ, danh sách sản phẩm, tìm kiếm theo tên, lọc theo danh mục.
- Xem chi tiết sản phẩm.
- Giỏ hàng: thêm, sửa số lượng, xóa.
- Đặt hàng (checkout): nhập địa chỉ, chọn phương thức thanh toán.
- Thanh toán: **COD** hoặc **chuyển khoản ngân hàng VietQR**, SePay tự xác nhận đã nhận tiền (xem mục 2.1).
- Xem lịch sử đơn hàng và trạng thái đơn.

### Chủ shop (`seller`)
- Đăng ký tài khoản người bán / đăng nhập.
- Quản lý sản phẩm của shop mình: thêm, sửa, xóa; gồm tên, mô tả, giá, số lượng tồn, danh mục, ảnh.
- Xem đơn hàng của shop mình và cập nhật trạng thái xử lý.

### Admin (`admin`)
- Quản lý tài khoản người dùng: xem danh sách, khóa / mở khóa.
- Kiểm soát sản phẩm vi phạm: xem, ẩn / gỡ sản phẩm.
- Quản lý danh mục sản phẩm.
- Xác nhận đã hoàn tiền cho đơn chuyển khoản bị hủy.

### Trạng thái đơn hàng
`pending` (chờ xác nhận) → `confirmed` (đã xác nhận) → `shipping` (đang giao) → `delivered` (đã giao)
Có thể chuyển sang `cancelled` (đã hủy) khi đơn đang `pending`:
- Người mua tự hủy được khi đơn `pending` **và chưa thanh toán**.
- Chủ shop hủy được khi đơn `pending`. Nếu đơn đã chuyển khoản thì `paymentStatus` chuyển sang `refund_pending` (chờ admin chuyển trả rồi xác nhận → `refunded`).
- Chủ shop chỉ chuyển trạng thái tuần tự (không nhảy cóc). Đơn COD chuyển sang `delivered` thì tự động thành `paid`.

### Quy tắc nghiệp vụ
- Giỏ hàng có sản phẩm của nhiều shop thì khi checkout **tách thành nhiều đơn, mỗi shop một đơn**.
- Đặt hàng thành công thì trừ tồn kho (dùng MongoDB transaction, trừ có điều kiện `stock >= qty` nên không bán vượt tồn kho khi nhiều người mua cùng lúc). Hủy đơn thì hoàn tồn kho.
- Các đơn tách ra từ cùng một lần checkout dùng chung `paymentGroup`, và chung **một mã thanh toán**: người mua chuyển khoản một lần cho cả nhóm.
- Lưu giá sản phẩm vào đơn tại thời điểm đặt (snapshot), không tham chiếu giá hiện tại.
- Sản phẩm bị admin ẩn hoặc hết hàng thì không thể thêm vào giỏ.

### 2.1 Chuyển khoản VietQR + SePay
- Người mua chuyển khoản vào **tài khoản ngân hàng của chủ dự án** bằng mã VietQR (ảnh từ `vietqr.app`, số tiền + nội dung điền sẵn). Quét được bằng mọi app ngân hàng, MoMo, ZaloPay.
- Mỗi lần checkout có 1 **mã thanh toán** `paymentCode` = `PAYMENT_CODE_PREFIX` + 8 chữ số (ví dụ `T712345678`), dùng làm nội dung chuyển khoản, chung cho cả nhóm đơn.
- SePay đọc biến động số dư. T7shop nhận giao dịch qua 2 đường, cùng lưu vào `banktransactions` (unique `sepayId`, nên trùng lặp không cộng tiền 2 lần):
  - **Tra cứu API** (`GET my.sepay.vn/userapi/transactions/list`, `Authorization: Bearer <SEPAY_API_TOKEN>`): trang chuyển khoản hỏi `/payment/:groupId/status` mỗi 5 giây. Cả 5 web server dùng chung **1 lượt tra cứu mỗi 5 giây** nhờ khóa trong collection `sync_states` (không giữ trạng thái trong bộ nhớ). Chạy được trên localhost.
  - **Webhook** `POST /payment/sepay/webhook` (`Authorization: Apikey <SEPAY_WEBHOOK_KEY>`, trả `{"success": true}`). Cần địa chỉ public.
- Mã thanh toán tìm trong `code` của SePay hoặc trong nội dung (không phân biệt hoa thường). Tổng tiền đã nhận theo mã ≥ tổng các đơn chưa hủy thì đánh dấu `paid`. Chuyển thiếu thì trang hiện số còn thiếu.
- Hủy đơn đã chuyển khoản → `refund_pending`. Admin chuyển trả bằng tay rồi bấm "Đã hoàn tiền" ở `/admin/refunds` → `refunded`. SePay chỉ đọc giao dịch, không chuyển tiền được.
- Thông tin ngân hàng + token nằm trong **`.env.secret` (không commit)**, mẫu ở `.env.secret.example`. Thiếu file thì VietQR tự ẩn. Không có `SEPAY_API_TOKEN` thì không tự tra cứu (chỉ còn webhook).
- Phần gọi API nằm ở `core/services/sepay.js`. Quy tắc nghiệp vụ nằm trong `models/Order.js` và `models/BankTransaction.js`.

## 3. Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Runtime / Web framework | Node.js 22 (image `node:22-alpine`) + Express 5 (tự bắt lỗi async) |
| View engine | EJS + `express-ejs-layouts` (render phía server), Bootstrap 5 + Bootstrap Icons (phục vụ từ `node_modules`, không cần CDN) |
| Database | MongoDB, replica set `rs0` |
| ODM | Mongoose |
| Session | `express-session` + `connect-mongo` (lưu session trong MongoDB) |
| Mật khẩu | `bcryptjs` (bản JS thuần của bcrypt, không cần build native trong Docker) |
| Upload ảnh | `multer`, lưu vào Docker volume dùng chung |
| Validate input | `express-validator` |
| Thanh toán | VietQR (ảnh QR từ `vietqr.app`) + SePay (API giao dịch + webhook), gọi bằng `fetch` có sẵn của Node 22 |
| Load balancer | Nginx (round-robin) |
| Triển khai | Docker + Docker Compose |

## 4. Kiến trúc hệ thống

```
                        Người dùng (trình duyệt)
                                  │
                                  ▼
                     ┌──────────────────────────┐
                     │ Nginx LB  localhost:8088 │   round-robin
                     └────────────┬─────────────┘
        ┌──────────┬──────────────┼──────────────┬──────────┐
        ▼          ▼              ▼              ▼          ▼
    ┌──────┐   ┌──────┐       ┌──────┐       ┌──────┐   ┌──────┐
    │ web1 │   │ web2 │       │ web3 │       │ web4 │   │ web5 │   (cùng 1 image Node.js/Express)
    └──┬───┘   └──┬───┘       └──┬───┘       └──┬───┘   └──┬───┘
       │          │   volume dùng chung: uploads/  │          │
       └──────────┴──────────────┬───────────────┴──────────┘
                                 │  mongodb://mongo1,mongo2/?replicaSet=rs0
              ┌──────────────────┼─────────────────────┐
              ▼                  ▼                     ▼
     ┌────────────────┐  ┌────────────────┐   ┌────────────────┐
     │ mongo1 PRIMARY │─▶│ mongo2 SECONDARY│   │ mongo-arbiter  │
     │ (lưu trữ chính)│  │ (sao lưu, dự   │   │ (chỉ bỏ phiếu, │
     │                │  │  phòng)        │   │ không lưu data)│
     └────────────────┘  └────────────────┘   └────────────────┘
```

### 4.1 Web tier (5 server)
- 5 container `web1`…`web5` chạy **cùng một image** `t7shop-web:latest`, cùng code, cùng biến môi trường (trừ `SERVER_NAME`). Chỉ `web1` khai báo `build`; `web2`…`web5` dùng lại image đó (`pull_policy: never`), vì 5 service cùng build một tag sẽ xung đột.
- Docker healthcheck gọi `/health`; Nginx chỉ khởi động khi cả 5 web đã `healthy`.
- **Stateless:** không lưu gì trong bộ nhớ của từng server. Session nằm trong MongoDB, ảnh nằm trên volume chung. Vì vậy request nào cũng có thể vào server nào.
- Mỗi response gắn header `X-Served-By: <SERVER_NAME>` để demo cân bằng tải.
- Endpoint `GET /health` trả `200` để kiểm tra server còn sống.

### 4.2 Load balancer
- Nginx `upstream` gồm `web1:3000` … `web5:3000`, thuật toán **round-robin** mặc định. Cổng trên máy host: `LB_PORT` (mặc định **8088**, vì 8080 trên máy dev đã bị dùng).
- `proxy_next_upstream error timeout http_502 http_503 http_504`: server chết thì request tự chuyển sang server kế tiếp, người dùng không thấy lỗi.
- `max_fails=3 fail_timeout=30s`: server lỗi sẽ tạm bị loại, request chuyển sang server khác.
- `client_max_body_size 30m` (5 ảnh × 5MB + form).
- Mỗi worker Nginx giữ bộ đếm round-robin riêng nên phân bố không đều tuyệt đối từng request, nhưng tổng thể vẫn chia đều.

### 4.3 Data tier (2 server data + 1 arbiter)
- `mongo1`: **primary**, nơi đọc và ghi chính. Đặt `priority` cao hơn.
- `mongo2`: **secondary**, tự đồng bộ từ primary (replication). Khi primary sập, mongo2 **tự động được bầu làm primary**.
- `mongo-arbiter`: chỉ bỏ phiếu bầu, **không lưu dữ liệu**. Cần có nó vì replica set 2 node không thể tự failover (cần đa số phiếu).
- Ứng dụng kết nối bằng connection string replica set, driver tự phát hiện primary mới khi failover:
  `mongodb://mongo1:27017,mongo2:27017/t7shop?replicaSet=rs0`
- `readPreference=primary` (mặc định) để tránh đọc dữ liệu cũ. Không đọc từ secondary trừ khi có quyết định khác.
- Mỗi node mongo có volume dữ liệu riêng (`mongo1-data`, `mongo2-data`).
- Replica set được khởi tạo bởi service một lần `mongo-init` chạy `docker/mongo/init-replica.sh` (an toàn khi chạy lại). Các web server chỉ khởi động sau khi `mongo-init` hoàn tất.
- Cổng MongoDB mở ra máy host **chỉ trên 127.0.0.1**, dùng cổng khác 27017 để không trùng MongoDB cài sẵn trên máy: `mongo1` → `localhost:27018`, `mongo2` → `localhost:27019`. Kết nối từ máy host (Compass, mongosh) **phải thêm `directConnection=true`**, vì tên `mongo1`/`mongo2` trong replica set chỉ phân giải được bên trong mạng Docker.
- Khi `mongo1` bật lại, nó đồng bộ phần dữ liệu còn thiếu từ `mongo2` rồi lấy lại vai trò primary (priority 2).

## 5. Cấu trúc thư mục (MVC)

```
projectSAD/
├── CLAUDE.md
├── docker-compose.yml
├── .env.example
├── docker/
│   ├── nginx/
│   │   └── nginx.conf            # cấu hình load balancer
│   └── mongo/
│       └── init-replica.sh       # khởi tạo replica set rs0
└── app/                          # 1 image Docker, chạy trên cả 5 web server
    ├── models/                   # ███ M — MODEL: schema + TOÀN BỘ quy tắc nghiệp vụ
    │   ├── User.js               #   register, authenticate, toggleLock, rememberShippingInfo
    │   ├── Shop.js               #   getOrCreateForOwner
    │   ├── Category.js           #   createUnique, removeIfEmpty, listWith...ProductCount
    │   ├── Product.js            #   decrease/increaseStock, isVisibleTo, createForShop,
    │   │                         #   updateDetails, removeOwned, toggleHidden
    │   ├── Cart.js               #   loadForUser, addProduct, updateQuantity, groupByShop,
    │   │                         #   summary, assertReadyForCheckout
    │   ├── BankTransaction.js    #   record, totalReceived, syncFromSePay (giao dịch tiền vào)
    │   └── Order.js              #   createFromCart, bankTransferInfo, checkBankPayment,
    │                             #   applyBankPayment, handleSePayWebhook, markRefunded, cancelByBuyer,
    │                             #   updateStatusBySeller, statsForShop
    ├── views/                    # ███ V — VIEW: template EJS, chỉ hiển thị (chia theo đối tượng)
    │   ├── auth/                 #   login, register
    │   ├── home/                 #   index (trang chủ)
    │   ├── products/             #   list, detail (người mua) · seller-list, form (chủ shop) · admin-list (admin)
    │   ├── cart/                 #   index
    │   ├── orders/               #   checkout, list, detail (người mua) · seller-list, seller-detail (chủ shop)
    │   ├── payments/             #   bank-transfer (mã VietQR)
    │   ├── dashboard/            #   index (tổng quan chủ shop)
    │   ├── users/                #   index (admin)
    │   ├── categories/           #   index (admin)
    │   ├── refunds/              #   index (admin)
    │   ├── layouts/              #   main (người mua), seller, admin
    │   ├── partials/             #   head, header, footer, sidebar, flash, form-errors, product-card, pagination, order-status
    │   └── errors/               #   403, 404, 500
    ├── controllers/              # ███ C — CONTROLLER: nhận request → gọi Model → render (1 file / đối tượng)
    │   ├── AuthController.js     #   đăng ký, đăng nhập, đăng xuất
    │   ├── HomeController.js     #   trang chủ, /health
    │   ├── ProductController.js  #   list, detail · sellerList, showCreate/create, showEdit/update, remove · adminList, toggleHide
    │   ├── CartController.js     #   show, add, update, remove
    │   ├── OrderController.js    #   showCheckout, placeOrder, myOrders, myOrderDetail, cancelByBuyer · sellerList, sellerDetail, updateStatus
    │   ├── PaymentController.js  #   showBankTransfer, status, sepayWebhook
    │   ├── DashboardController.js
    │   ├── UserController.js     #   admin: list, toggleLock
    │   ├── CategoryController.js #   admin: list, create, remove
    │   └── RefundController.js   #   admin: list, markDone
    ├── routes/                   # URL → middleware (phân quyền) → controller, nhóm theo khu vực URL
    │   ├── index.js
    │   ├── auth.routes.js        #   /register, /login, /logout
    │   ├── buyer.routes.js       #   /, /products, /cart, /checkout, /payment, /orders
    │   ├── seller.routes.js      #   /seller/* (requireRole seller + loadMyShop)
    │   └── admin.routes.js       #   /admin/* (requireRole admin)
    ├── core/                     # phụ trợ (không thuộc M/V/C)
    │   ├── config/               #   env.js, db.js (replica set), session.js (connect-mongo)
    │   ├── middlewares/          #   auth, locals, shop (loadMyShop), upload (multer), validate, errorHandler
    │   ├── validators/index.js   #   luật express-validator cho từng form
    │   ├── services/sepay.js     #   ảnh VietQR, gọi API giao dịch SePay, kiểm API Key webhook
    │   └── utils/                #   format.js (VNĐ, slugify, backTo/isSafePath), errors.js (BusinessError),
    │                             #   transaction.js (runInTransaction)
    ├── database/seed.js          # dữ liệu mẫu (npm run seed / seed:reset)
    ├── public/                   # css, js, ảnh tĩnh
    ├── uploads/                  # mount Docker volume dùng chung (ảnh sản phẩm)
    ├── app.js                    # tạo Express app, gắn middleware, routes
    ├── server.js                 # kết nối DB rồi listen
    ├── Dockerfile
    └── package.json
```

Quy ước: mỗi đối tượng có 1 controller `<Đối tượng>Controller.js` và 1 thư mục view cùng tên số nhiều (`ProductController` ↔ `views/products/`).
Trang dành riêng cho chủ shop / admin đặt tiền tố `seller-` / `admin-` (ví dụ `products/seller-list.ejs`), hàm controller tương ứng là `sellerList`, `adminList`.
`views/layouts/`, `views/partials/`, `views/errors/` là phần dùng chung, không phải trang riêng.
Phân quyền vẫn nằm ở routes (theo khu vực URL), nên một controller có thể phục vụ nhiều vai trò.

### Quy tắc phân tầng MVC (bắt buộc)
- **Model** (`models/`): schema, validation dữ liệu, truy vấn và **mọi quy tắc nghiệp vụ** (tồn kho, tách đơn theo shop, chuyển trạng thái, quyền sở hữu, transaction). Vi phạm nghiệp vụ thì ném `BusinessError` (`core/utils/errors.js`). **Không** biết gì về `req`/`res`/session/flash.
- **View** (`views/`): chỉ hiển thị dữ liệu được truyền vào. **Không** truy vấn DB, **không** tự tính điều kiện nghiệp vụ: dùng thuộc tính của Model (ví dụ `order.canBuyerCancel`, `order.needsOnlinePayment`, `product.isAvailable`).
- **Controller** (`controllers/`): đọc `req`, kiểm tra lỗi validate, gọi **một** hàm Model, bắt `BusinessError` để hiện thông báo (flash hoặc form), rồi `res.render` / `res.redirect`. Không viết transaction hay quy tắc nghiệp vụ ở đây.
- **Routes** chỉ ánh xạ URL + middleware → controller, không chứa logic.
- Phân quyền làm ở **middleware** (`requireLogin`, `requireRole('seller')`…), không rải `if role` khắp controller.
- Seller chỉ được thao tác trên sản phẩm và đơn **của shop mình**. Luôn lọc theo `shopId` của user đang đăng nhập.

## 6. Mô hình dữ liệu (Mongoose)

| Collection | Trường chính |
|---|---|
| `users` | `name`, `email` (unique), `passwordHash`, `role` (`buyer`/`seller`/`admin`), `phone`, `address`, `isLocked`, timestamps |
| `shops` | `owner` (ref User, unique), `name`, `description`, timestamps |
| `categories` | `name` (unique), `slug` |
| `banktransactions` | `sepayId` (unique), `amount`, `content`, `referenceCode`, `transactionDate`, `paymentCode` — giao dịch tiền vào do SePay báo |
| `sync_states` | khóa dùng chung cho lượt tra cứu SePay (`lastRunAt`, `lastId`) |
| `products` | `shop` (ref Shop), `category` (ref Category), `name`, `description`, `price`, `stock`, `images[]`, `status` (`active`/`hidden`), timestamps. Text index trên `name` để tìm kiếm |
| `carts` | `user` (ref User, unique), `items[]: { product, quantity }` |
| `orders` | `buyer`, `shop`, `paymentGroup`, `items[]: { product, name, price, image, quantity }` (snapshot), `totalAmount`, `shippingAddress { fullName, phone, address }`, `note`, `paymentMethod` (`cod`/`vietqr`), `paymentStatus` (`unpaid`/`paid`/`refund_pending`/`refunded`), `paymentCode`, `status`, timestamps |
| `sessions` | do `connect-mongo` tự quản lý |

## 7. Routes chính

| Nhóm | Method & URL | Mô tả |
|---|---|---|
| Auth | `GET/POST /register`, `GET/POST /login`, `POST /logout` | Đăng ký (chọn buyer/seller), đăng nhập, đăng xuất |
| Buyer | `GET /` | Trang chủ |
| | `GET /products?q=&category=` | Danh sách, tìm kiếm, lọc |
| | `GET /products/:id` | Chi tiết sản phẩm |
| | `GET /cart`, `POST /cart/add`, `POST /cart/update`, `POST /cart/remove` | Giỏ hàng |
| | `GET /checkout`, `POST /checkout` | Đặt hàng |
| | `GET /payment/:groupId`, `GET /payment/:groupId/status` | Trang chuyển khoản VietQR cho cả nhóm đơn / trạng thái (JSON, trang tự hỏi 5 giây một lần) |
| | `POST /payment/sepay/webhook` | SePay báo giao dịch (không cần đăng nhập, xác thực bằng API Key) |
| | `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel` | Đơn của tôi |
| Seller | `GET /seller` | Dashboard |
| | `GET /seller/products`, `GET/POST /seller/products/new`, `GET/POST /seller/products/:id/edit`, `POST /seller/products/:id/delete` | CRUD sản phẩm |
| | `GET /seller/orders`, `GET /seller/orders/:id`, `POST /seller/orders/:id/status` | Xử lý đơn |
| Admin | `GET /admin/users`, `POST /admin/users/:id/lock` | Quản lý tài khoản (bật/tắt khóa; không khóa được admin) |
| | `GET /admin/products`, `POST /admin/products/:id/hide` | Kiểm soát sản phẩm (bật/tắt ẩn) |
| | `GET/POST /admin/categories`, `POST /admin/categories/:id/delete` | Danh mục |
| | `GET /admin/refunds`, `POST /admin/refunds/:id/done` | Đơn chuyển khoản bị hủy chờ hoàn tiền |
| Hệ thống | `GET /health` | Health check cho load balancer |

## 8. UX/UI (tham khảo Amazon, giữ đơn giản)
- Header: logo T7shop, ô tìm kiếm lớn ở giữa, icon giỏ hàng có số lượng, menu tài khoản.
- Trang chủ / danh sách: lưới thẻ sản phẩm (ảnh, tên, giá, nút "Thêm vào giỏ").
- Chi tiết: ảnh bên trái; tên, giá, tồn kho, chọn số lượng, nút "Thêm vào giỏ" / "Mua ngay" bên phải.
- Seller/Admin dùng layout riêng có sidebar.
- Responsive cơ bản (desktop + mobile).
- Giao diện tiếng Việt, tiền tệ VNĐ (định dạng `1.250.000 ₫`).

## 9. Bảo mật tối thiểu
- Hash mật khẩu bằng bcrypt. Không bao giờ lưu hoặc log mật khẩu thô.
- Cookie session: `httpOnly`, `sameSite=lax`. Secret lấy từ `.env`.
- Validate mọi input bằng `express-validator`. Email chỉ `trim` + `toLowerCase`, **không** dùng `normalizeEmail()` (nó xóa dấu chấm của Gmail). Kiểm tra giá trị enum lấy từ query (ví dụ `status`) bằng `Object.hasOwn`, không dùng `obj[key]`.
- Redirect: không bao giờ redirect thẳng theo `Referer` hay `returnTo`. Dùng `backTo(req, fallback)` / `isSafePath()` trong `utils/format.js`, chỉ cho phép path nội bộ cùng hostname.
- Không gọi `req.flash()` khi session chưa có flash: làm vậy sẽ ghi một session rác vào MongoDB. `/health` được đăng ký trước middleware session. Upload chỉ nhận `jpg/png/webp`, tối đa 5MB, đổi tên file ngẫu nhiên.
- Kiểm tra quyền sở hữu (seller ↔ shop, buyer ↔ order) ở mọi thao tác sửa/xóa.
- Tài khoản bị khóa thì không đăng nhập được.
- `.env` **được commit** theo quyết định của chủ dự án (2026-12-03), để người clone chạy được ngay. Hệ quả là `SESSION_SECRET` trong repo là công khai. Khi triển khai thật phải đổi secret và bỏ `.env` khỏi git.
- Thông tin ngân hàng và `SEPAY_API_TOKEN` chỉ nằm trong `.env.secret` (đã có trong `.gitignore`), **không bao giờ** đưa vào `.env` hay commit. Webhook SePay so API Key bằng `timingSafeEqual`.

## 10. Biến môi trường (`.env.example`)
Repo đã có sẵn `.env`; `.env.example` là bản mẫu. `SERVER_NAME` do docker-compose đặt cho từng container.
```
NODE_ENV=production
PORT=3000
MONGO_URI=mongodb://mongo1:27017,mongo2:27017/t7shop?replicaSet=rs0
SESSION_SECRET=change_me_to_a_long_random_string
UPLOAD_DIR=/app/uploads
LB_PORT=8088
```
Thông tin ngân hàng và SePay nằm trong `.env.secret` (KHÔNG commit, docker-compose đọc nếu có):
```
VIETQR_BANK=MBBank            # tên viết tắt hoặc mã BIN ngân hàng
VIETQR_ACCOUNT_NO=...
VIETQR_ACCOUNT_NAME=...
SEPAY_API_TOKEN=...           # đọc được mọi giao dịch: giữ kín
SEPAY_WEBHOOK_KEY=...         # API Key khi tạo webhook trên SePay
PAYMENT_CODE_PREFIX=T7
```

## 11. Lệnh thường dùng
```bash
docker compose up -d --build                     # build và chạy toàn bộ hệ thống -> http://localhost:8088
docker compose exec web1 npm run seed            # tạo dữ liệu mẫu (chỉ khi DB trống)
docker compose exec web1 npm run seed:reset      # xóa sạch và tạo lại dữ liệu mẫu
bash database/restore.sh                         # nạp DB + ảnh từ bản export trong repo (database/)
bash database/export.sh                          # xuất DB + ảnh hiện tại vào database/ để commit
docker compose ps                                # trạng thái các container
docker compose logs -f web1                      # log 1 web server
docker compose exec mongo1 mongosh --eval "rs.status().members.map(m => m.name + ' ' + m.stateStr)"
docker compose exec mongo1 mongosh t7shop        # vào DB

# Demo cân bằng tải: xem header X-Served-By đổi qua web1..web5
for i in $(seq 10); do curl -s -D - -o /dev/null localhost:8088/health | grep -i x-served-by; done
docker compose stop web2 web3                    # web còn lại vẫn phục vụ, không lỗi
docker compose start web2 web3

# Demo failover DB: mongo2 tự lên PRIMARY sau vài giây, web vẫn đọc/ghi được
docker compose stop mongo1
docker compose exec mongo2 mongosh --eval "rs.status().members.map(m => m.name + ' ' + m.stateStr)"
docker compose start mongo1                      # mongo1 đồng bộ lại rồi lấy lại vai trò primary

docker compose down                              # dừng (giữ dữ liệu)
docker compose down -v                           # dừng và XÓA toàn bộ dữ liệu + ảnh
```
Sau khi sửa code trong `app/`: `docker compose up -d --build` (build lại image và khởi động lại 5 web).

### Tài khoản mẫu (sau khi seed)
| Vai trò | Email | Mật khẩu |
|---|---|---|
| Admin | `admin@t7shop.vn` | `admin123` |
| Chủ shop | `seller1@t7shop.vn`, `seller2@t7shop.vn`, `seller3@t7shop.vn` | `seller123` |
| Người mua | `buyer@t7shop.vn` | `buyer123` |

## 12. Kế hoạch triển khai (theo giai đoạn) — ✅ đã hoàn thành cả 9 giai đoạn

1. **Hạ tầng:** `docker-compose.yml` gồm mongo1, mongo2, mongo-arbiter, 5 web, nginx. Script init replica set. Kiểm tra `rs.status()`.
2. **Khung ứng dụng:** Express + EJS + cấu trúc MVC, kết nối Mongoose qua replica set, session connect-mongo, `/health`, header `X-Served-By`, layout và partials.
3. **Auth & phân quyền:** đăng ký/đăng nhập 3 role, middleware `requireLogin` / `requireRole`, khóa tài khoản.
4. **Seller:** tạo shop, CRUD sản phẩm, upload ảnh vào volume chung.
5. **Buyer:** trang chủ, danh sách, tìm kiếm/lọc, chi tiết, giỏ hàng.
6. **Đặt hàng & thanh toán:** checkout tách đơn theo shop, trừ tồn kho bằng transaction, COD + thanh toán (ban đầu giả lập, sau đó thử MoMo test, cuối cùng là chuyển khoản VietQR + SePay), lịch sử đơn, hủy đơn.
7. **Seller xử lý đơn:** danh sách đơn của shop, cập nhật trạng thái.
8. **Admin:** quản lý user, ẩn sản phẩm vi phạm, quản lý danh mục, xác nhận hoàn tiền.
9. **Kiểm thử & demo:** seed dữ liệu; demo cân bằng tải (tắt 1–2 web server), demo failover (tắt mongo1), kiểm tra dữ liệu vẫn còn và session vẫn giữ.

## 13. Ngoài phạm vi (giai đoạn sau)
Vận chuyển / phí ship, khuyến mãi / mã giảm giá, chat, đánh giá sản phẩm, cổng ví điện tử (MoMo/ZaloPay merchant), hoàn tiền tự động, thông báo email, đọc từ secondary, HTTPS.

## 14. Quy ước code
- JavaScript (CommonJS hoặc ESM, chọn một và thống nhất ở giai đoạn 2), async/await, không dùng callback lồng nhau.
- Tên file: model `PascalCase.js`, controller `PascalCaseController.js`, view `kebab-case.ejs`.
- Lỗi được gom về middleware `errorHandler`, render `errors/500.ejs`.
- Dùng flash message để báo kết quả thao tác cho người dùng.
- Commit nhỏ, mỗi commit một việc rõ ràng.
