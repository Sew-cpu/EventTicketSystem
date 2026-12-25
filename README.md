# VéViệt — Hệ Thống Đặt Vé Sự Kiện Phân Tán (Đề Tài 03)

Dự án hoàn chỉnh môn **Phát triển ứng dụng phân tán** — xây dựng nền tảng đặt vé sự kiện trực tuyến xử lý bất đồng bộ, chịu tải tranh chấp cao, chống bán lố vé, chống tạo đơn trùng, tự động cô lập thông điệp lỗi và cập nhật trạng thái trực tiếp theo thời gian thực.

---

## 1. Kiến Trúc Tổng Thể Hệ Thống

```mermaid
flowchart LR
    subgraph Client["Người dùng cuối (Trình duyệt)"]
        UI["VéViệt Web UI\n(React + TypeScript + Tailwind)"]
    end

    subgraph Edge["Cổng giao tiếp (Port 3000)"]
        NGINX["Nginx Reverse Proxy\n(/api/* & WebSocket /hubs/*)"]
    end

    subgraph Core["Các dịch vụ .NET 10"]
        API["Ticket.Api (Port 8080)\nREST + Swagger + SignalR Hub\n+ HealthChecks"]
        BW["Booking.Worker\nCompeting Consumer\nAtomic SQL + Retry/DLQ"]
        GRPC["Payment.Grpc (Port 5001)\nInternal gRPC over HTTP/2 (h2c)"]
        AW["Audit.Worker\nIndependent Audit Subscriber"]
    end

    subgraph Infra["Hạ tầng dữ liệu & Hàng đợi"]
        PG[("PostgreSQL 16\nEvents · Bookings\nProcessedMessages · AuditLogs")]
        MQ[["RabbitMQ 3 Management\nWork Queue: q.booking.jobs\nDLQ: q.booking.dlq\nTopic: ex.booking.events"]]
    end

    UI <-->|"HTTP & WebSocket"| NGINX
    NGINX -->|"REST /api/*"| API
    NGINX <-->|"SignalR /hubs/tickets"| API

    API -->|"1. Lưu đơn Pending"| PG
    API -->|"2. Publish Persistent Job"| MQ
    MQ -->|"3. Consume (prefetch=5, manual ack)"| BW
    BW <-->|"4. ValidatePayment (Deadline 3s)"| GRPC
    BW -->|"5. Atomic SQL UPDATE & Commit"| PG
    BW -->|"6. Publish booking.confirmed / rejected"| MQ

    MQ -->|"q.audit.logs (booking.#)"| AW
    AW -->|"Ghi AuditLogs"| PG

    MQ -->|"q.signalr.updates (booking.*)"| API
```

### Cấu trúc thư mục dự án

```text
EventTicketSystem/
├── EventTicketSystem.sln
├── docker-compose.yml           # Điều phối 7 container + Named Volumes + Healthchecks
├── README.md                    # Tài liệu kiến trúc & kịch bản demo bảo vệ
├── src/
│   ├── BuildingBlocks/          # Shared Contracts, RabbitMQ v7 Topology, EF Core DbContext, Serilog, Protos
│   ├── Ticket.Api/              # ASP.NET Core Web API (REST + Swagger + SignalR Hub + SignalR Consumer + HealthChecks)
│   ├── Booking.Worker/          # Worker xử lý hàng đợi đặt vé, gọi gRPC, trừ vé nguyên tử, phát sự kiện miền
│   ├── Payment.Grpc/            # Dịch vụ gRPC nội bộ (HTTP/2 h2c) kiểm tra hạn mức thanh toán
│   ├── Audit.Worker/            # Subscriber độc lập nhận sự kiện từ Topic Exchange ghi bảng AuditLogs
│   └── ticket-web/              # Giao diện người dùng cuối VéViệt (React + Vite + TypeScript + Tailwind + Nginx)
└── scripts/
    └── demo-tests.http          # Tập kịch bản kiểm thử nhanh REST API, Idempotency-Key, gRPC & DLQ
```

---

## 2. Hướng Dẫn Khởi Chạy Bằng 1 Lệnh

Yêu cầu máy đã bật **Docker Desktop** (hoặc Docker Engine + Docker Compose v2+).

Tại thư mục `EventTicketSystem`, chạy lệnh duy nhất:

```bash
docker compose up --build -d
```

Kiểm tra trạng thái toàn bộ dịch vụ:

```bash
docker compose ps
```

### Bảng địa chỉ truy cập sau khi khởi chạy

| Thành phần | Địa chỉ truy cập | Mô tả |
| :--- | :--- | :--- |
| **Giao diện người dùng VéViệt** | http://localhost:3000 | Trang khám phá sự kiện, chi tiết `/events/{id}`, Checkout, Ví vé QR & Hủy vé |
| **Chế độ Demo bảo vệ đồ án** | http://localhost:3000/?demo=1 | Bật bảng **Kiểm thử hệ thống** (10 luồng tranh vé, chống trùng, gRPC, DLQ), chuyển 3 tài khoản demo & hiện Correlation ID |
| **Ticket.Api — Swagger UI** | http://localhost:8080/swagger | Tài liệu tương tác OpenAPI cho toàn bộ REST API |
| **Kiểm tra sức khỏe (Readiness)** | http://localhost:8080/health/ready | Kiểm tra kết nối thực tế tới PostgreSQL và RabbitMQ |
| **RabbitMQ Management UI** | http://localhost:15672 | Quản trị Queue, Exchange, DLQ (Tài khoản: `guest` / `guest`) |
| **Payment.Grpc (Nội bộ)** | `http://payment-grpc:5001` (Host: `5001`) | Dịch vụ gRPC nội bộ chạy thuần HTTP/2 (`h2c`) |
| **PostgreSQL 16** | `localhost:5432` | DB: `event_tickets` · User: `ets_user` · Pass: `ets_password` |

---

## 3. Các Điểm Nhấn Kỹ Thuật Phục Vụ Bảo Vệ Đồ Án

1. **Ranh giới đồng bộ & bất đồng bộ rõ ràng**:
   - **REST API (`POST /bookings`)**: Nhận yêu cầu từ người dùng, xác thực đầu vào, lưu đơn `Pending` và đẩy job bền vững vào `q.booking.jobs` (bật Publisher Confirms), trả ngay `202 Accepted` để giải phóng kết nối nhanh.
   - **gRPC nội bộ (`Payment.Grpc`)**: Giao tiếp đồng bộ tốc độ cao trên HTTP/2 (`h2c`) giữa `Booking.Worker` và `Payment.Grpc` với hợp đồng chặt `payment.proto` (có khai báo `reserved` đảm bảo tương thích ngược), gắn `Deadline = 3 giây` và truyền `x-correlation-id` qua Metadata.
   - **RabbitMQ Work Queue (`q.booking.jobs`)**: Sử dụng 100% API bất đồng bộ của `RabbitMQ.Client` 7.x, queue `durable: true`, message `Persistent = true`, `autoAck: false`, giới hạn `prefetchCount: 5`, và chỉ gọi `BasicAckAsync` **sau khi** giao dịch PostgreSQL đã commit thành công.
   - **RabbitMQ Topic Exchange (`ex.booking.events`)**: Khi xử lý xong đơn, `Booking.Worker` phát sự kiện miền (`booking.confirmed` hoặc `booking.rejected`) theo chuẩn envelope có `schemaVersion: "1.0"`. Hai subscriber dùng **2 hàng đợi độc lập** (`q.audit.logs` cho `Audit.Worker` và `q.signalr.updates` cho `Ticket.Api`) để không bao giờ tranh mất thông điệp của nhau.

2. **Chống bán lố vé tuyệt đối (Atomic SQL) & Idempotency 2 tầng**:
   - Tuyệt đối không đọc `RemainingTickets` ra bộ nhớ C# rồi trừ. `Booking.Worker` thực thi câu lệnh SQL nguyên tử ngay trong transaction:
     ```sql
     UPDATE "Events"
     SET "RemainingTickets" = "RemainingTickets" - @qty
     WHERE "Id" = @eventId AND "RemainingTickets" >= @qty;
     ```
   - **API Idempotency**: Header `Idempotency-Key` kết hợp Unique Index trên PostgreSQL giúp gửi trùng tuần tự hay đồng thời đều chỉ tạo đúng 1 đơn vé duy nhất.
   - **Worker Idempotency**: Kiểm tra bảng `ProcessedMessages` (`MessageId`) kết hợp khóa dòng `SELECT 1 FROM "Bookings" WHERE "Id" = @id FOR UPDATE` và kiểm tra `Status == 'Pending'` trong cùng transaction trước khi trừ vé.

3. **Xử lý lỗi, Retry Exponential Backoff + Jitter & Dead-Letter Queue (DLQ)**:
   - Lỗi tạm thời (gRPC `DeadlineExceeded` / `Unavailable` hoặc gián đoạn mạng ngắn): tự động retry tối đa **3 lần** với thời gian chờ tăng mũ kèm nhiễu ngẫu nhiên (exponential backoff + jitter), đếm chính xác qua header `x-retry-count`. Quá 3 lần sẽ chuyển sang `q.booking.dlq`.
   - Gói tin hỏng định dạng JSON (Poison Message): bắt lỗi ngay và gọi `BasicNackAsync(requeue: false)` để chuyển thẳng qua `ex.booking.dlx` vào `q.booking.dlq`, không bao giờ gây vòng lặp vô hạn.
   - **Fail-fast khi Broker dừng**: Nếu RabbitMQ ngừng hoạt động, `Ticket.Api` không treo vô hạn mà ngắt sau 4 giây, rollback đơn `Pending` trong DB để giữ nhất quán dữ liệu và trả mã `503 Service Unavailable` kèm thông báo tiếng Việt thân thiện.

4. **SignalR thời gian thực & Nguồn dữ liệu chuẩn REST**:
   - `TicketHub` (`/hubs/tickets`) đẩy `EventTicketsUpdated` cập nhật số vé toàn trang và `BookingStatusUpdated` tới đúng nhóm người dùng đặt vé (`user:{userId}`).
   - Khi mạng chập chờn và SignalR tự kết nối lại (`onreconnected`), giao diện tự động gọi lại `JoinUserGroup` đồng thời truy vấn lại REST API (`GET /events`, `GET /users/{userId}/bookings`) vì **REST luôn là nguồn dữ liệu chuẩn**.

---

## 4. Kịch Bản Demo & Diễn Tập Lỗi Khi Bảo Vệ Môn Học

### Phần A — Trải nghiệm người dùng & 4 kịch bản tự động trên giao diện Web

1. Mở trình duyệt tại **http://localhost:3000** (giao diện người dùng cuối mặc định đã ẩn toàn bộ công cụ kỹ thuật/demo).
2. Thử tìm kiếm không dấu (`dem nhac`, `hoi thao`), lọc theo thành phố/khoảng giá, mở chi tiết sự kiện `/events/{id}` hoặc bấm **Xem nhanh**, chọn số lượng -> sang bước **Thanh toán (Checkout)** (nhập họ tên, email, SĐT 10 số, chọn phương thức thanh toán, đồng ý điều khoản) -> bấm **Xác nhận đặt vé** -> Quan sát trạng thái *Đang xử lý* tự động chuyển sang *Đã xác nhận* kèm **Mã QR vé điện tử**, tải ảnh vé PNG hoặc tải lịch `.ics`.
3. **Bật Chế độ Demo để bảo vệ đồ án**: Truy cập **http://localhost:3000/?demo=1** (hoặc bấm nút **`Chế độ demo: Tắt -> Đang bật`** ở góc dưới cùng bên phải Footer). Chuyển sang tab **Kiểm thử hệ thống** trên thanh điều hướng và bấm lần lượt 4 nút kịch bản:
   - **Chạy 10 luồng đồng thời tranh 3 vé cuối**: Hệ thống bắn đồng thời 10 luồng mua 1 vé vào sự kiện *Đêm nhạc Acoustic: Mùa thu Hà Nội* (còn 3 vé) -> Kết quả hiển thị trực quan: **đúng 3 đơn Đã xác nhận, 7 đơn Bị từ chối ("Sự kiện đã hết vé"), tồn vé về đúng 0 (0 oversell)**.
   - **Kiểm tra chống đặt trùng đơn**: Gửi 2 yêu cầu giống hệt nhau dùng chung mã định danh giao dịch -> Cả 2 lần nhận về cùng duy nhất 1 mã đơn.
   - **Kiểm tra giới hạn thanh toán nội bộ**: Gửi đơn đặt **99 vé** -> Dịch vụ `Payment.Grpc` trả `InvalidArgument` -> Đơn chuyển sang không thành công kèm đúng lý do *"Vượt quá hạn mức số lượng vé thanh toán cho phép"*.
   - **Gửi yêu cầu lỗi sang hàng đợi dự phòng**: Đẩy gói tin JSON hỏng vào `q.booking.jobs` -> Mở http://localhost:15672 (`guest` / `guest`) -> Vào tab **Queues and Streams** -> Kiểm tra `q.booking.dlq` tăng thêm 1 message, trong khi `Booking.Worker` vẫn hoạt động bình thường.
4. Quan sát bảng **Nhật ký sự kiện tự động** ngay cuối trang và bấm **Sao chép** mã truy vết để đối chiếu log trên terminal.

### Phần B — Diễn tập dừng `Booking.Worker` (Chứng minh tách rời bất đồng bộ & độ bền hàng đợi)

```bash
# 1. Tạm dừng dịch vụ xử lý đặt vé
docker compose stop booking-worker
```

- Quay lại trang web http://localhost:3000 đặt thử 1 vé -> Hệ thống **vẫn tiếp nhận bình thường** (`202 Accepted`), đơn hiển thị trạng thái **Đang chờ xác nhận**, và trên RabbitMQ (`http://localhost:15672`) hàng đợi `q.booking.jobs` tăng số message tồn đọng (`Ready`).

```bash
# 2. Khởi động lại dịch vụ xử lý đặt vé
docker compose start booking-worker
```

- Ngay khi `booking-worker` chạy lại, các công việc tồn đọng trong `q.booking.jobs` được tiêu thụ hết, số vé trên giao diện tự nhảy giảm tức thì và thẻ vé của người dùng tự chuyển sang **Đặt vé thành công** qua SignalR!

### Phần C — Diễn tập dừng `RabbitMQ` (Chứng minh trạng thái suy giảm Fail-fast & Tự hồi phục)

```bash
# 1. Tạm dừng message broker RabbitMQ
docker compose stop rabbitmq
```

- Kiểm tra trên tab **Kiểm thử hệ thống** (bấm *Kiểm tra kết nối*) hoặc gọi `GET http://localhost:8080/health/ready` -> Trả về `503` và báo **Hàng đợi xử lý: Đang tạm ngừng kết nối** (trong khi `/health/live` vẫn `200 Healthy` để container không bị restart oan).
- Thử bấm đặt vé mới -> API không bị treo mà phản hồi trong ~4 giây với thông báo tiếng Việt thân thiện: *"Hệ thống xử lý đặt vé đang tạm gián đoạn, vui lòng thử lại sau ít phút"*, đồng thời rollback sạch giao dịch DB.

```bash
# 2. Khởi động lại RabbitMQ
docker compose start rabbitmq
```

- Chờ vài giây để RabbitMQ lên lại: cả `Ticket.Api`, `Booking.Worker` và `Audit.Worker` đều tự động kết nối lại hàng đợi mà không cần khởi động lại container; trạng thái máy chủ xanh trở lại 100%.

### Phần D — Truy vết `CorrelationId` xuyên suốt các dịch vụ

Lấy một **Mã truy vết** đã sao chép trên giao diện (ví dụ `corr-...`) và chạy lệnh:

```bash
docker compose logs | findstr "corr-..."
```
*(hoặc `docker compose logs | grep "corr-..."` trên Linux/macOS/Git Bash)*

Bạn sẽ thấy cùng một mã truy vết xuất hiện nối tiếp nhau qua đủ 4 dịch vụ: `Ticket.Api` (nhận HTTP POST) -> `Payment.Grpc` (xác thực gRPC metadata) -> `Booking.Worker` (trừ vé SQL & phát domain event) -> `Audit.Worker` (ghi bảng `AuditLogs`) & `Ticket.Api` (đẩy thông báo SignalR).
