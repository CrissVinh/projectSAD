// Tự submit form khi đổi select / số lượng
document.querySelectorAll('[data-autosubmit]').forEach((el) => {
  el.addEventListener('change', () => el.form && el.form.requestSubmit());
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

// Giữ nguyên vị trí cuộn sau thao tác (thêm giỏ, sửa số lượng, đổi trạng thái...).
// Form POST -> server redirect về lại trang -> trình duyệt mặc định cuộn lên đầu.
// Lưu vị trí khi submit; chỉ khôi phục khi trang mở ra do redirect về đúng URL đó,
// nên trang render lại kèm lỗi validate (không redirect) vẫn hiện từ đầu để thấy lỗi.
(() => {
  const KEY = 't7-scroll';
  const here = () => location.pathname + location.search;

  document.addEventListener('submit', (e) => {
    if (e.defaultPrevented) return; // người dùng bấm "Hủy" ở hộp thoại xác nhận
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ url: here(), y: window.scrollY, t: Date.now() }));
    } catch (_) { /* sessionStorage bị chặn: bỏ qua */ }
  });

  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
  } catch (_) { return; }
  const nav = performance.getEntriesByType('navigation')[0];
  const redirected = nav ? nav.redirectCount > 0 : true;
  if (!saved || saved.url !== here() || !redirected || Date.now() - saved.t > 30000) return;

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const restore = () => window.scrollTo(0, saved.y);
  restore();
  window.addEventListener('load', restore, { once: true }); // ảnh tải xong làm trang cao hơn
})();

// Thông báo thành công tự ẩn sau 4 giây
document.querySelectorAll('.alert[data-autohide]').forEach((el) => {
  setTimeout(() => window.bootstrap && bootstrap.Alert.getOrCreateInstance(el).close(), 4000);
});

// Nút sao chép (số tài khoản, số tiền, nội dung chuyển khoản)
document.querySelectorAll('[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy);
      const icon = btn.querySelector('i');
      icon.className = 'bi bi-check2 text-success';
      setTimeout(() => (icon.className = 'bi bi-copy'), 1500);
    } catch (_) { /* trình duyệt chặn clipboard */ }
  });
});

// Trang chuyển khoản: hỏi server mỗi 5 giây, nhận đủ tiền thì chuyển sang danh sách đơn
(() => {
  const box = document.getElementById('bank-transfer');
  if (!box || !box.dataset.autoCheck) return;
  const state = document.getElementById('pay-state');
  let tries = 0;
  const tick = async () => {
    if (document.hidden) return setTimeout(tick, 5000); // tab ẩn thì tạm dừng
    try {
      const res = await fetch(box.dataset.statusUrl, { headers: { Accept: 'application/json' } });
      const data = await res.json();
      if (data.paid) {
        state.innerHTML = '<div class="alert alert-success py-2 mb-0"><i class="bi bi-check-circle me-1"></i>Đã nhận tiền! Đang chuyển trang…</div>';
        return setTimeout(() => location.assign('/orders'), 1500);
      }
      if (data.received !== Number(box.dataset.received)) return location.reload(); // nhận thêm tiền nhưng chưa đủ: hiện số còn thiếu
    } catch (_) { /* lỗi mạng: thử lại lần sau */ }
    if (++tries < 360) setTimeout(tick, 5000); // tối đa ~30 phút
  };
  setTimeout(tick, 5000);
})();
