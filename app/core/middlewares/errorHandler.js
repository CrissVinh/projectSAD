function notFound(req, res) {
  res.status(404).render('_errors/404', { title: 'Không tìm thấy trang' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error(err);
  if (err.name === 'CastError') {
    return res.status(404).render('_errors/404', { title: 'Không tìm thấy trang' });
  }
  res.status(err.status || 500).render('_errors/500', {
    title: 'Lỗi hệ thống',
    message: process.env.NODE_ENV === 'production' ? null : err.message,
  });
}

module.exports = { notFound, errorHandler };
