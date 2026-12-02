// Tự submit form khi đổi select / số lượng
document.querySelectorAll('[data-autosubmit]').forEach((el) => {
  el.addEventListener('change', () => el.form && el.form.submit());
});

// Hộp thoại xác nhận cho các thao tác quan trọng
document.querySelectorAll('form[data-confirm]').forEach((form) => {
  form.addEventListener('submit', (e) => {
    if (!window.confirm(form.dataset.confirm)) e.preventDefault();
  });
});

// Đăng ký: hiện ô "Tên shop" khi chọn Bán hàng
const shopGroup = document.getElementById('shop-name-group');
if (shopGroup) {
  document.querySelectorAll('input[name="role"]').forEach((r) =>
    r.addEventListener('change', () => shopGroup.classList.toggle('d-none', r.value !== 'seller' || !r.checked))
  );
}

// Chi tiết sản phẩm: đổi ảnh chính khi bấm thumbnail
document.querySelectorAll('.t7-thumb').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('main-image').src = btn.dataset.src;
    document.querySelectorAll('.t7-thumb').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

// Xem trước ảnh trước khi upload
document.querySelectorAll('input[type=file][data-preview]').forEach((input) => {
  const box = document.querySelector(input.dataset.preview);
  input.addEventListener('change', () => {
    box.innerHTML = '';
    [...input.files].slice(0, 5).forEach((f) => {
      const img = document.createElement('img');
      img.src = URL.createObjectURL(f);
      box.appendChild(img);
    });
  });
});
