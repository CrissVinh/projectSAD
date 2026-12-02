#!/bin/bash
# Khởi tạo replica set rs0: mongo1 (primary, priority 2), mongo2 (secondary), mongo-arbiter (arbiter).
# Script an toàn khi chạy lại: nếu replica set đã tồn tại thì bỏ qua bước initiate.
set -e

for host in mongo1 mongo2 mongo-arbiter; do
  echo "Đang chờ $host..."
  until mongosh --host "$host" --quiet --eval "db.adminCommand('ping').ok" >/dev/null 2>&1; do sleep 2; done
done

mongosh --host mongo1 --quiet --eval '
try {
  rs.status();
  print("Replica set rs0 đã được khởi tạo trước đó.");
} catch (e) {
  rs.initiate({
    _id: "rs0",
    members: [
      { _id: 0, host: "mongo1:27017", priority: 2 },
      { _id: 1, host: "mongo2:27017", priority: 1 },
      { _id: 2, host: "mongo-arbiter:27017", arbiterOnly: true }
    ]
  });
  print("Đã khởi tạo replica set rs0.");
}'

echo "Đang chờ bầu PRIMARY..."
until mongosh "mongodb://mongo1:27017,mongo2:27017/?replicaSet=rs0" --quiet \
  --eval "quit(db.hello().isWritablePrimary ? 0 : 1)" >/dev/null 2>&1; do sleep 2; done

mongosh "mongodb://mongo1:27017,mongo2:27017/?replicaSet=rs0" --quiet \
  --eval 'rs.status().members.forEach(m => print(m.name + " -> " + m.stateStr))'
echo "Replica set sẵn sàng."
