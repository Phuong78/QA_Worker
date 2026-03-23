# QA Intelligence Workspace (QA Brain / Project QA Copilot)

Workspace Intelligence dành riêng cho QA, chạy 100% Local. Không làm automation test, tập trung phân tích requirement, thiết kế test case, phân tích rủi ro và lên kế hoạch kiểm thử qua RAG System (Retrieval-Augmented Generation).

## 1. Yêu cầu & Mục tiêu Hệ thống

- **Chạy 100% Local:** Đảm bảo tính bảo mật dữ liệu tuyệt đối. Không upload tài liệu dự án ra bên ngoài.
- **Tương thích:** Tối ưu hóa cho MacBook (Apple Silicon M2, 16GB RAM). Không gây crash hệ thống, không ngốn hết RAM.
- **Không dùng Docker Desktop:** Sử dụng **Podman Desktop** để quản lý Container tĩnh, nhẹ và an toàn hơn.
- **Tích hợp OpenClaw:** Tận dụng container OpenClaw hiện có (đã kết nối Discord) để làm Task Orchestrator mà không phá vỡ cấu trúc và code hiện có.
- **Bảo toàn dữ liệu (Storage):** Dữ liệu lưu trữ phải tách biệt khỏi vòng đời container. Đảm bảo app chạy êm, hỗ trợ việc clear cache trên ổ cứng sẽ không gây ra lỗi hay làm mất dữ liệu history cũng như cấu hình.

## 2. Đặc tả Output & Hành vi của Bot (QA Persona)

Để hệ thống hoạt động chuẩn như một "Senior QA Engineer" áp dụng luồng **Shift-Left Testing**, các Agent sẽ tuân thủ nguyên tắc sau:
1. **QA Checklists (Output bằng tiếng Anh):** Hệ thống tự động tạo các Action Item Checklist cho mỗi module/màn hình mới (VD: *[ ] Static Requirement Analysis, [ ] Find Ambiguities, [ ] Identify Test Data, [ ] Design Happy/Negative Paths, [ ] Design Integration Risk Scenarios...*).
2. **Test Cases (Đa dạng văn phong - Dynamic Styling):** 
   - **Chế độ Học hỏi (Few-Shot Prompting):** Nếu QA cung cấp 1-2 testcase mẫu của dự án hiện tại, Bot sẽ tự động phân tích cấu trúc, tone giọng, cách viết step/expected result và "bắt chước" viết các testcase tiếp theo y hệt văn phong đó.
   - **Chế độ Chuẩn hóa (Modern BDD 2024):** Nếu không có mẫu, Bot mặc định sử dụng chuẩn BDD/Gherkin mới nhất (`Given - When - Then`) kết hợp với template truyền thống (`Title`, `Pre-condition`, `Steps`, `Expected Output`) bằng Simple English. Đảm bảo tính Executable và dễ đọc cho cả Dev lẫn Product Owner.
3. **Giao tiếp & Đề xuất (tiếng Việt):** Bot sẽ báo cáo công việc, giải thích lý do, và gợi ý bước tiếp theo (Next actions) bằng tiếng Việt tự nhiên. Nó sẽ luôn dự báo các việc đang làm, chuẩn bị làm theo góc nhìn của một QA Lead.
4. **Self-Check (Bắt buộc):** Bước tự đánh giá chéo. Trước khi trả Testcase cuối cùng ra Discord, một Agent độc lập sẽ tự động (self-reflect) rà quét lại lượng Testcase sinh ra so với tài liệu gốc để đảm bảo độ phủ (100% Coverage), bổ sung ngay nếu có Requirement bị bỏ sót.

## 3. Kiến trúc Hệ thống

Hệ thống bao gồm các thành phần:

- **Tài liệu dự án (Document Ingestor):** BRD, SRS, Note, Markdown, PDF, API, Jira Export.
- **Vector Database (Qdrant):** Podman container chạy **Qdrant** phục vụ lưu trữ knowledge base (vector embeddings) nhanh, nhẹ và tối ưu.
- **LLM Reasoning Engine:** Sử dụng **Ollama** cài đặt native (khai thác trọn vẹn sức mạnh Metal API của M2 thay vì nhốt vào Podman). Các models local ưu tiên:
  - `qwen2.5:7b` / `llama3:8b`: LLM Core chuyên logic và sinh văn bản QA. Chúng chỉ tiêu biểu 4.5 - 5GB RAM, đảm bảo không gặp tình trạng crash hệ thống 16GB.
  - `nomic-embed-text`: LLM tạo vector embeddings (rất nhẹ và chính xác cho RAG).
- **QA Agents Backend (Python/FastAPI):** Lõi xử lý logic viết bằng Python (FastAPI + LlamaIndex) chạy ở môi trường ảo Local, giao tiếp với máy chủ OpenClaw qua HTTP Webhooks. Các nhánh Agents gồm:
  - `Requirement Analyzer`: Phân tích bóc tách requirements, check tính chặt chẽ.
  - `Test Designer`: Hỗ trợ lên luồng thiết kế functional test, edge case, security.
  - `Risk Analyzer`: Phân tích chéo các rủi ro (high risk, integration risk, performance).
  - `QA Planner & Checklist Generator`: Kế hoạch kiểm thử, checklist regression/release.
- **Giao diện & Tiện ích Điều phối:**
  - **Discord UI (Giao tiếp Tiếng Việt Tự nhiên):** Toàn bộ tương tác trên Discord là ngôn ngữ tự nhiên Tiếng Việt. User không bắt buộc phải dùng slash commands (`/`). Có thể chat hỏi đáp bình thường ("Ê bot, cái màn hình giỏ hàng mới bị đổi spec chỗ nào vậy?"). Bot sẽ hiểu ngữ cảnh, truy xuất Qdrant và trả lời bằng giọng văn của một QA Lead.
  - **Web UI:** (Tùy chọn) Giao diện quản trị Admin/Dashboard cũng sẽ 100% bằng Tiếng Việt.
  - **OpenClaw Orchestrator (Podman Container):** Node JS trung lập chịu trách nhiệm pass routing các request từ Discord đến QA Backend API. Mọi dữ liệu trả về đều được LLM chuẩn hóa sang Tiếng Việt.

## 4. Cấu trúc Thư mục Hệ thống (Directory Layout)

Kiến trúc thư mục thiết kế cho tính an toàn dữ liệu lịch sử cực cao:

```text
/Users/phuongthanhnguyen/Documents/QA_Worker/
├── README.md               # Tài liệu tổng quan kiến trúc này
├── app/                    # Mã nguồn Backend AI cốt lõi (FastAPI, LlamaIndex, Prompts)
│   ├── main.py             # Entry point API Server
│   ├── agents/             # Chứa logic của từng QA Agent
│   ├── api/                # Các endpoint routers giao tiếp với OpenClaw
│   └── core/               # Prompts structure, configs nghiệp vụ chung
├── input_docs/             # Inbox nơi QA thả các tài liệu gốc vào (BRD, SRS, PDF)
├── storage/                # THƯ MỤC VẬT LÝ AN TOÀN - KHÔNG BAO GIỜ XÓA
│   ├── qdrant_data/        # Nơi map volume lưu vector từ Qdrant Podman container
│   └── sqldb/              # Chứa DB Relation tĩnh SQLite (Lịch sử chat, QA Plan metadata)
└── cache/                  # Thư mục chứa dải rác temp (sẽ auto dọn/clear thoải mái không lỗi)
```

## 5. Hướng dẫn Cài đặt & Triển khai Các Thành Phần

### Bước 1: Chuẩn bị Môi trường Backend (Máy Mac Host)

1. Mở Terminal, di chuyển tới thư mục dự án và thiết lập môi trường ảo Python cô lập:
   ```bash
   cd /Users/phuongthanhnguyen/Documents/QA_Worker
   python3 -m venv .venv
   source .venv/bin/activate
   ```
2. Cài đặt các thư viện lõi AI (chúng ta sẽ dump ra `requirements.txt` sau):
   ```bash
   pip install fastapi uvicorn llama-index qdrant-client sqlalchemy
   ```

### Bước 2: Cài Đặt AI Engine (Ollama Native)

*(Lưu ý: Không dùng Ollama trên Docker/Podman vì không ăn được sức mạnh GPU của M2).*
1. Tải và Cài đặt bản Mac Native từ thẻ Downloads của trang chủ `ollama.com`.
2. Kéo các Model nhỏ mà mạnh về:
   ```bash
   ollama pull qwen2.5:7b       # Model phân tích logic chính
   ollama pull nomic-embed-text # Model tách context tạo vector embeddings 
   ```

### Bước 3: Bootstrapping Vector Database (Qdrant trên Podman)

Thiết lập Container Qdrant trong trạng thái lưu Volume vĩnh viễn mapping vào Host:

```bash
# Đảm bảo tạo sẵn thư mục vật lý storage
mkdir -p /Users/phuongthanhnguyen/Documents/QA_Worker/storage/qdrant_data

# Run Podman Container Qdrant
podman run -d \
   -p 6333:6333 -p 6334:6334 \
   -v /Users/phuongthanhnguyen/Documents/QA_Worker/storage/qdrant_data:/qdrant/storage:z \
   --name qdrant_local \
   --restart always \
   docker.io/qdrant/qdrant:latest
```

### Bước 4: Chạy QA Backend Server Xử Lý

Chạy API Server với port 8000 từ app source:
```bash
# Active môi trường và chạy live-reload server (Dev)
source .venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
API này sẽ call sang `http://localhost:6333` (Qdrant) và `http://localhost:11434` (Ollama Native).

### Bước 5: Binding Giao tiếp cho OpenClaw

Cấu hình OpenClaw Container của bạn gọi sang QA Backend:
- Khi nhận text/slash command `/testcase xxx` từ Discord API, OpenClaw sẽ ping HTTP POST tới QA Backend.
- Do Backend nằm tại Host, cấu trúc Webhook sẽ là `http://host.containers.internal:8000/api/dispatch`. API trả text/json markdown và OpenClaw reply lại Discord. Setup này miễn nhiễm hoàn toàn rủi ro vỡ base cấu trúc OpenClaw.

## 6. Các bước triển khai tiếp theo (Bussiness Layer)

Để một RAG áp dụng vào QA đạt hiệu năng cao thay vì chỉ là chatbot hỏi đáp nhảm, 3 hạng mục cần xoáy sâu thiết kế:
1. **Schema Knowledge Base (Chunk Strategy):** Thuật toán cắt mảnh tài liệu (SRS/BRD) hiệu quả theo Context Paragraphs để không mất dấu mục lục khi nhồi vào Vector DB.
2. **System Prompts Configuration:** Thiết kế Prompts nghiệp vụ phân cứng kẹp chặt để ép LLM trả kết quả theo chuẩn format Markdown, Table hay Checklist. 
3. **Agent Workflows:** Khớp nối luồng đi giữa các module.

---

## 7. Các Workflows Thực Tế (Demos)

Dưới đây là 3 kịch bản workflow (luồng công việc) điển hình cho thấy độ linh hoạt của hệ thống:

### Workflow 1: Trực tiếp từ Máy Mac (Local Admin / Data Prep)
*Phù hợp khi QA Lead import lượng lớn tài liệu dự án lúc đầu Sprint.*
1. **Input:** QA kéo/thả các file `SRS_v1.pdf`, `BRD_Ecom.docx` vào thư mục `/Users/.../QA_Worker/input_docs/` trên máy Mac.
2. **Trigger:** QA mở Terminal Mac gõ một lệnh trigger nhanh, hoặc qua Swagger UI (`localhost:8000/docs`) ấn nút `/api/ingest_all`.
3. **Process:** LlamaIndex trong Backend FastAPI sẽ quét thư mục, chia nhỏ (chunk) file và tạo vector đẩy vào Qdrant.
4. **Output:** Hệ thống báo Ingest thành công. Dữ liệu sẵn sàng để phân tích.

### Workflow 2: Tương tác qua Kênh Discord (Team Collaboration)
*Phù hợp khi Dev và QA đang thảo luận trong một Discord Server của dự án.*
1. **Input:** Một Dev vừa viết xong spec API, kéo file `Payment_API.md` vào khung chat Discord và gõ `/ingest_doc`.
2. **Process:** Bot OpenClaw nhận message, phát hiện file đính kèm, lập tức gửi URL file đó về Backend API trên con Mac M2 qua webhook. Backend download file tĩnh từ Discord, nhồi vào Qdrant.
3. **Action:** QA trong kênh đó gõ lệnh tiếp theo: `/testcase payment_api_v1`.
4. **Output:** Ngay trong khung chat Discord, Backend trả về 1 list markdown các test case Functional & Security. Cả team cùng xem và comment.

### Workflow 3: Xử lý linh hoạt từ iPhone / Điện thoại (Mobile QA)
*Phù hợp khi QA di chuyển, nhận yêu cầu thay đổi (CR) nóng từ khách hàng gửi qua ảnh chụp hoặc file nhỏ qua Zalo/Mail, cần AI "đọc" liền.*
1. **Input:** QA tải bức ảnh "Thiết kế UI màn hình Giỏ hàng mới" hoặc file `CR_Cart.pdf` xuống iPhone. Mở app Discord trên iPhone, chọn ảnh/PDF đó, gõ kèm câu lệnh `/risk_analysis` hoặc `/design_test`.
2. **Process:** 
   - Ảnh/pdf được gửi lên Discord. OpenClaw lại tuýt còi Backend Mac M2.
   - **Với Ảnh/Image:** Backend sử dụng OCR (như `easyocr` của Python) hoặc 1 Model Vision (như `llama3.2-vision` chạy trên Ollama) để "đọc" ảnh UI -> trích xuất text và feature.
   - **Với PDF/Text:** Backend dùng PyPDF2 bung text như bình thường.
3. **Output:** Trong vòng 5-10 giây, ngay trên màn hình iPhone đang mở Discord, QA nhận được báo cáo: *"Rủi ro UI mới không khớp với Spec cũ, cần update 3 Test Case sau: ..."*. QA duyệt xong đi nhậu tiếp. Trải nghiệm hoàn toàn liền mạch không chạm mặt máy tính.
