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
  { name: 'Điện tử', color: ['#1e3a8a', '#3b82f6'] },
  { name: 'Thời trang', color: ['#9d174d', '#f472b6'] },
  { name: 'Nhà cửa & Đời sống', color: ['#065f46', '#34d399'] },
  { name: 'Sách', color: ['#78350f', '#f59e0b'] },
  { name: 'Thể thao', color: ['#7c2d12', '#fb923c'] },
  { name: 'Làm đẹp', color: ['#5b21b6', '#a78bfa'] },
];

const SELLERS = [
  { name: 'Trần Minh Công', email: 'seller1@t7shop.vn', shop: 'Góc Công Nghệ', desc: 'Phụ kiện và thiết bị điện tử chính hãng.' },
  { name: 'Lê Thu Hà', email: 'seller2@t7shop.vn', shop: 'Hà Fashion', desc: 'Thời trang và mỹ phẩm cho mọi lứa tuổi.' },
  { name: 'Phạm Văn Nam', email: 'seller3@t7shop.vn', shop: 'Nhà Sách & Đời Sống', desc: 'Sách hay, đồ gia dụng và dụng cụ thể thao.' },
];

// [tên, danh mục (index), giá, tồn kho, shop (index), mô tả]
const PRODUCTS = [
  ['Tai nghe Bluetooth chống ồn T7 Pro', 0, 1290000, 40, 0, 'Chống ồn chủ động, pin 30 giờ, kết nối Bluetooth 5.3.'],
  ['Chuột không dây công thái học', 0, 450000, 60, 0, 'Thiết kế ôm tay, 6 nút, pin sạc USB-C.'],
  ['Bàn phím cơ 87 phím RGB', 0, 890000, 25, 0, 'Switch hot-swap, đèn RGB, kết nối có dây và không dây.'],
  ['Sạc dự phòng 20.000mAh sạc nhanh', 0, 520000, 80, 0, 'Sạc nhanh 22.5W, 2 cổng USB-A và 1 cổng USB-C.'],
  ['Loa Bluetooth mini chống nước', 0, 650000, 0, 0, 'Chống nước IPX7, âm bass mạnh, pin 12 giờ.'],
  ['Đồng hồ thông minh theo dõi sức khỏe', 0, 1590000, 15, 0, 'Đo nhịp tim, SpO2, theo dõi giấc ngủ, chống nước 5ATM.'],
  ['Cáp sạc USB-C bện dù 2m', 0, 120000, 200, 0, 'Hỗ trợ sạc nhanh 60W, độ bền cao.'],
  ['Áo thun cotton unisex basic', 1, 159000, 120, 1, 'Cotton 100%, form rộng, nhiều màu.'],
  ['Quần jean nam ống đứng', 1, 399000, 50, 1, 'Chất jean co giãn nhẹ, bền màu.'],
  ['Váy liền nữ dáng xòe', 1, 459000, 30, 1, 'Chất liệu voan mềm, phù hợp đi chơi và dự tiệc.'],
  ['Áo khoác gió chống nước', 1, 349000, 45, 1, 'Nhẹ, gấp gọn, chống nước nhẹ.'],
  ['Giày sneaker trắng basic', 1, 590000, 35, 1, 'Đế cao su êm, dễ phối đồ.'],
  ['Son kem lì lâu trôi', 5, 189000, 100, 1, 'Lên màu chuẩn, giữ màu 8 giờ.'],
  ['Kem chống nắng SPF50+', 5, 249000, 70, 1, 'Kết cấu mỏng nhẹ, không gây bết dính.'],
  ['Sữa rửa mặt dịu nhẹ', 5, 145000, 90, 1, 'Phù hợp da nhạy cảm, độ pH cân bằng.'],
  ['Đắc Nhân Tâm', 3, 86000, 150, 2, 'Cuốn sách kinh điển về nghệ thuật giao tiếp và ứng xử.'],
  ['Nhà Giả Kim', 3, 79000, 120, 2, 'Tiểu thuyết nổi tiếng của Paulo Coelho.'],
  ['Clean Code — Mã sạch', 3, 320000, 20, 2, 'Sách gối đầu giường cho lập trình viên.'],
  ['Bình giữ nhiệt inox 500ml', 2, 199000, 75, 2, 'Giữ nóng 12 giờ, giữ lạnh 24 giờ.'],
  ['Bộ nồi chảo chống dính 5 món', 2, 1150000, 12, 2, 'Phủ chống dính ceramic, dùng được bếp từ.'],
  ['Đèn bàn LED chống cận', 2, 279000, 40, 2, '3 chế độ sáng, điều chỉnh độ sáng vô cấp.'],
  ['Thảm tập yoga TPE 6mm', 4, 229000, 55, 2, 'Chống trượt hai mặt, kèm túi đựng.'],
  ['Tạ tay bọc cao su 5kg (cặp)', 4, 390000, 25, 2, 'Bọc cao su chống trầy sàn.'],
  ['Dây nhảy thể lực có đếm số', 4, 95000, 100, 2, 'Bộ đếm điện tử, dây cáp lõi thép.'],
];

function wrap(text, max = 18) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    if ((line + ' ' + word).trim().length > max) {
      lines.push(line.trim());
      line = word;
    } else line += ' ' + word;
  }
  lines.push(line.trim());
  return lines.slice(0, 4);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Sinh ảnh minh họa SVG cho sản phẩm mẫu
function makeImage(name, [c1, c2]) {
  const filename = `seed-${crypto.randomBytes(8).toString('hex')}.svg`;
  const lines = wrap(name);
  const startY = 200 - (lines.length - 1) * 22;
  const text = lines
    .map((l, i) => `<text x="200" y="${startY + i * 44}" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#fff">${esc(l)}</text>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="340" cy="60" r="90" fill="#fff" opacity=".08"/><circle cx="40" cy="370" r="120" fill="#fff" opacity=".06"/>${text}<text x="200" y="370" text-anchor="middle" font-family="Arial" font-size="18" fill="#fff" opacity=".7">T7shop</text></svg>`;
  fs.writeFileSync(path.join(uploadDir, filename), svg);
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

  for (const [name, ci, price, stock, si, description] of PRODUCTS) {
    await Product.create({
      name, price, stock, description,
      category: categories[ci]._id,
      shop: shops[si]._id,
      images: [makeImage(name, CATEGORIES[ci].color)],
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
