#!/usr/bin/env bash
# Khôi phục dữ liệu T7shop từ database/ vào hệ thống Docker đang chạy.
# CẢNH BÁO: xóa dữ liệu hiện có của các collection rồi nạp lại từ bản export.
# Chạy từ thư mục gốc dự án:  bash database/restore.sh
set -euo pipefail
cd "$(dirname "$0")/.."
URI="mongodb://mongo1:27017,mongo2:27017/?replicaSet=rs0"

echo "Đang khôi phục MongoDB..."
docker compose exec -T mongo1 mongorestore --uri "$URI" --nsInclude 't7shop.*' --drop \
  --archive --gzip --quiet < database/dump/t7shop.archive.gz

echo "Đang khôi phục ảnh sản phẩm..."
docker compose cp database/uploads/. web1:/app/uploads/ >/dev/null 2>&1
docker compose exec -T -u root web1 sh -c 'rm -f /app/uploads/.gitkeep; chown -R node:node /app/uploads'

echo "Xong. Mở http://localhost:${LB_PORT:-8088}"
