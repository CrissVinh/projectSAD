#!/usr/bin/env bash
# Xuất dữ liệu hiện tại của T7shop ra thư mục database/ (để đưa lên git):
#   - database/dump/t7shop.archive.gz : toàn bộ DB t7shop (trừ sessions)
#   - database/uploads/               : ảnh sản phẩm trong Docker volume
# Chạy từ thư mục gốc dự án khi hệ thống đang chạy:  bash database/export.sh
set -euo pipefail
cd "$(dirname "$0")/.."
URI="mongodb://mongo1:27017,mongo2:27017/?replicaSet=rs0"

echo "Đang xuất MongoDB..."
docker compose exec -T mongo1 mongodump --uri "$URI" --db t7shop --excludeCollection sessions \
  --archive --gzip --quiet > database/dump/t7shop.archive.gz

echo "Đang xuất ảnh sản phẩm..."
find database/uploads -type f ! -name .gitkeep -delete
docker compose cp web1:/app/uploads/. database/uploads/ >/dev/null 2>&1

echo "Xong: $(du -h database/dump/t7shop.archive.gz | cut -f1) dữ liệu, $(find database/uploads -type f ! -name .gitkeep | wc -l | xargs) ảnh."
