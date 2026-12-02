const { body } = require('express-validator');
const { slugify } = require('../utils/format');

const PHONE_RE = /^(0|\+84)\d{9,10}$/;

// Không dùng normalizeEmail(): nó xóa dấu chấm của Gmail (a.b@gmail.com -> ab@gmail.com)
const email = () => body('email').trim().toLowerCase().isEmail().withMessage('Email không hợp lệ.');

const register = [
  body('name').trim().notEmpty().withMessage('Vui lòng nhập họ tên.').isLength({ max: 100 }),
  email(),
  body('phone').optional({ values: 'falsy' }).trim().matches(PHONE_RE).withMessage('Số điện thoại không hợp lệ.'),
  body('password').isLength({ min: 6 }).withMessage('Mật khẩu tối thiểu 6 ký tự.'),
  body('confirmPassword')
    .custom((v, { req }) => v === req.body.password)
    .withMessage('Mật khẩu xác nhận không khớp.'),
  body('role').isIn(['buyer', 'seller']).withMessage('Loại tài khoản không hợp lệ.'),
  body('shopName')
    .if(body('role').equals('seller'))
    .trim()
    .notEmpty()
    .withMessage('Vui lòng nhập tên shop.')
    .isLength({ max: 100 }),
];

const login = [
  email(),
  body('password').notEmpty().withMessage('Vui lòng nhập mật khẩu.'),
];

const product = [
  body('name').trim().notEmpty().withMessage('Vui lòng nhập tên sản phẩm.').isLength({ max: 200 }).withMessage('Tên tối đa 200 ký tự.'),
  body('description').trim().isLength({ max: 5000 }).withMessage('Mô tả tối đa 5000 ký tự.'),
  body('price').isInt({ min: 0, max: 1e10 }).withMessage('Giá phải là số nguyên không âm (VNĐ).').toInt(),
  body('stock').isInt({ min: 0, max: 1e6 }).withMessage('Số lượng tồn phải là số nguyên không âm.').toInt(),
  body('category').isMongoId().withMessage('Vui lòng chọn danh mục.'),
];

const checkout = [
  body('fullName').trim().notEmpty().withMessage('Vui lòng nhập tên người nhận.').isLength({ max: 100 }),
  body('phone').trim().matches(PHONE_RE).withMessage('Số điện thoại không hợp lệ.'),
  body('address').trim().notEmpty().withMessage('Vui lòng nhập địa chỉ giao hàng.').isLength({ max: 300 }),
  body('note').trim().isLength({ max: 500 }).withMessage('Ghi chú tối đa 500 ký tự.'),
  body('paymentMethod').isIn(['cod', 'online_mock']).withMessage('Vui lòng chọn phương thức thanh toán.'),
];

const category = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Vui lòng nhập tên danh mục.')
    .bail()
    .isLength({ max: 60 })
    .withMessage('Tên danh mục tối đa 60 ký tự.')
    .bail()
    .custom((v) => slugify(v) !== '')
    .withMessage('Tên danh mục phải chứa ít nhất một chữ cái hoặc chữ số.'),
];

const mockPayment = [
  body('cardNumber')
    .customSanitizer((v) => String(v || '').replace(/\s+/g, ''))
    .matches(/^\d{16}$/)
    .withMessage('Số thẻ phải gồm 16 chữ số.'),
  body('cardName').trim().notEmpty().withMessage('Vui lòng nhập tên chủ thẻ.'),
  body('expiry').trim().matches(/^(0[1-9]|1[0-2])\/\d{2}$/).withMessage('Ngày hết hạn có dạng MM/YY.'),
  body('cvv').trim().matches(/^\d{3}$/).withMessage('CVV gồm 3 chữ số.'),
];

module.exports = { register, login, product, checkout, category, mockPayment };
