/* Tạo dữ liệu mẫu cho T7shop.
 *   npm run seed        -> chỉ tạo khi chưa có dữ liệu
 *   npm run seed:reset  -> xóa sạch dữ liệu cũ rồi tạo lại
 * Chạy trong container: docker compose exec web1 npm run seed
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { connectDB } = require('../core/config/db');
const { uploadDir } = require('../core/config/env');
const User = require('../models/User');
const Shop = require('../models/Shop');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Cart = require('../models/Cart');
const Order = require('../models/Order');

const CATEGORIES = [
  { name: 'Điện tử' },
  { name: 'Thời trang' },
  { name: 'Nhà cửa & Đời sống' },
  { name: 'Sách' },
  { name: 'Thể thao' },
  { name: 'Làm đẹp' },
];

const SELLERS = [
  { name: 'Trần Minh Công', email: 'seller1@t7shop.vn', shop: 'Góc Công Nghệ', desc: 'Phụ kiện và thiết bị điện tử chính hãng.' },
  { name: 'Lê Thu Hà', email: 'seller2@t7shop.vn', shop: 'Hà Fashion', desc: 'Thời trang và mỹ phẩm cho mọi lứa tuổi.' },
  { name: 'Phạm Văn Nam', email: 'seller3@t7shop.vn', shop: 'Nhà Sách & Đời Sống', desc: 'Sách hay, đồ gia dụng và dụng cụ thể thao.' },
];

// [tên, danh mục (index), giá, tồn kho, shop (index), mô tả, ảnh trong database/seed-images/*.jpg]
const PRODUCTS = [
  ['Tai nghe Bluetooth chống ồn T7 Pro', 0, 1290000, 40, 0, 'Chống ồn chủ động, pin 30 giờ, kết nối Bluetooth 5.3.', 'tai-nghe-bluetooth'],
  ['Chuột không dây công thái học', 0, 450000, 60, 0, 'Thiết kế ôm tay, 6 nút, pin sạc USB-C.', 'chuot-khong-day'],
  ['Bàn phím cơ 87 phím RGB', 0, 890000, 25, 0, 'Switch hot-swap, đèn RGB, kết nối có dây và không dây.', 'ban-phim-co'],
  ['Sạc dự phòng 20.000mAh sạc nhanh', 0, 520000, 80, 0, 'Sạc nhanh 22.5W, 2 cổng USB-A và 1 cổng USB-C.', 'sac-du-phong'],
  ['Loa Bluetooth mini chống nước', 0, 650000, 0, 0, 'Chống nước IPX7, âm bass mạnh, pin 12 giờ.', 'loa-bluetooth'],
  ['Đồng hồ thông minh theo dõi sức khỏe', 0, 1590000, 15, 0, 'Đo nhịp tim, SpO2, theo dõi giấc ngủ, chống nước 5ATM.', 'dong-ho-thong-minh'],
  ['Cáp sạc USB-C bện dù 2m', 0, 120000, 200, 0, 'Hỗ trợ sạc nhanh 60W, độ bền cao.', 'cap-usb-c'],
  ['Áo thun cotton unisex basic', 1, 159000, 120, 1, 'Cotton 100%, form rộng, nhiều màu.', 'ao-thun'],
  ['Quần jean nam ống đứng', 1, 399000, 50, 1, 'Chất jean co giãn nhẹ, bền màu.', 'quan-jean'],
  ['Váy liền nữ dáng xòe', 1, 459000, 30, 1, 'Chất liệu voan mềm, phù hợp đi chơi và dự tiệc.', 'vay-lien'],
  ['Áo khoác gió chống nước', 1, 349000, 45, 1, 'Nhẹ, gấp gọn, chống nước nhẹ.', 'ao-khoac-gio'],
  ['Giày sneaker trắng basic', 1, 590000, 35, 1, 'Đế cao su êm, dễ phối đồ.', 'giay-sneaker'],
  ['Son kem lì lâu trôi', 5, 189000, 100, 1, 'Lên màu chuẩn, giữ màu 8 giờ.', 'son-kem'],
  ['Kem chống nắng SPF50+', 5, 249000, 70, 1, 'Kết cấu mỏng nhẹ, không gây bết dính.', 'kem-chong-nang'],
  ['Sữa rửa mặt dịu nhẹ', 5, 145000, 90, 1, 'Phù hợp da nhạy cảm, độ pH cân bằng.', 'sua-rua-mat'],
  ['Đắc Nhân Tâm', 3, 86000, 150, 2, 'Cuốn sách kinh điển về nghệ thuật giao tiếp và ứng xử.', 'dac-nhan-tam'],
  ['Nhà Giả Kim', 3, 79000, 120, 2, 'Tiểu thuyết nổi tiếng của Paulo Coelho.', 'nha-gia-kim'],
  ['Clean Code — Mã sạch', 3, 320000, 20, 2, 'Sách gối đầu giường cho lập trình viên.', 'clean-code'],
  ['Bình giữ nhiệt inox 500ml', 2, 199000, 75, 2, 'Giữ nóng 12 giờ, giữ lạnh 24 giờ.', 'binh-giu-nhiet'],
  ['Bộ nồi chảo chống dính 5 món', 2, 1150000, 12, 2, 'Phủ chống dính ceramic, dùng được bếp từ.', 'bo-noi-chao'],
  ['Đèn bàn LED chống cận', 2, 279000, 40, 2, '3 chế độ sáng, điều chỉnh độ sáng vô cấp.', 'den-ban'],
  ['Thảm tập yoga TPE 6mm', 4, 229000, 55, 2, 'Chống trượt hai mặt, kèm túi đựng.', 'tham-yoga'],
  ['Tạ tay bọc cao su 5kg (cặp)', 4, 390000, 25, 2, 'Bọc cao su chống trầy sàn.', 'ta-tay'],
  ['Dây nhảy thể lực có đếm số', 4, 95000, 100, 2, 'Bộ đếm điện tử, dây cáp lõi thép.', 'day-nhay'],
];

// Ảnh sản phẩm mẫu: ảnh chụp từ Unsplash (giấy phép Unsplash, dùng miễn phí), xem database/seed-images/CREDITS.md
const SEED_IMAGE_DIR = path.join(__dirname, 'seed-images');

// Chép ảnh mẫu vào thư mục upload với tên ngẫu nhiên (giống ảnh do seller upload)
function copySeedImage(key) {
  const filename = `seed-${crypto.randomBytes(8).toString('hex')}.jpg`;
  fs.copyFileSync(path.join(SEED_IMAGE_DIR, `${key}.jpg`), path.join(uploadDir, filename));
  return filename;
}

async function main() {
  await connectDB();
  const reset = process.argv.includes('--reset');

  if (!reset && (await User.exists({ email: 'admin@t7shop.vn' }))) {
    console.log('Dữ liệu mẫu đã tồn tại. Dùng "npm run seed:reset" để tạo lại.');
    return;
  }
  if (reset) {
    await Promise.all([User, Shop, Category, Product, Cart, Order].map((M) => M.deleteMany({})));
    fs.readdirSync(uploadDir).filter((f) => f.startsWith('seed-')).forEach((f) => fs.unlinkSync(path.join(uploadDir, f)));
    console.log('Đã xóa dữ liệu cũ.');
  }
  fs.mkdirSync(uploadDir, { recursive: true });
  await Promise.all([User, Shop, Category, Product, Cart, Order].map((M) => M.syncIndexes()));

  const hash = (p) => User.hashPassword(p);
  await User.create({ name: 'Quản trị viên', email: 'admin@t7shop.vn', passwordHash: await hash('admin123'), role: 'admin' });
  const buyer = await User.create({
    name: 'Nguyễn Văn An', email: 'buyer@t7shop.vn', passwordHash: await hash('buyer123'), role: 'buyer',
    phone: '0901234567', address: '12 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
  });

  const shops = [];
  for (const s of SELLERS) {
    const u = await User.create({ name: s.name, email: s.email, passwordHash: await hash('seller123'), role: 'seller' });
    shops.push(await Shop.create({ owner: u._id, name: s.shop, description: s.desc }));
  }

  const categories = [];
  for (const c of CATEGORIES) categories.push(await Category.create({ name: c.name }));

  for (const [name, ci, price, stock, si, description, image] of PRODUCTS) {
    await Product.create({
      name, price, stock, description,
      category: categories[ci]._id,
      shop: shops[si]._id,
      images: [copySeedImage(image)],
    });
  }

  console.log('Đã tạo dữ liệu mẫu:');
  console.table([
    { role: 'Admin', email: 'admin@t7shop.vn', password: 'admin123' },
    { role: 'Chủ shop', email: 'seller1@t7shop.vn (… seller3)', password: 'seller123' },
    { role: 'Người mua', email: buyer.email, password: 'buyer123' },
  ]);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
