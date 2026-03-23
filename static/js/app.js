document.addEventListener('DOMContentLoaded', () => {

    // --- State & DOM Elements ---
    let activeTicketId = null;
    let isGenerating = false;
    let fetchControllers = {}; // For AbortController
    let currentPlanId = null; // Store testplan ID for editing

    // Core Modals & Navigation
    const navItems = document.querySelectorAll('.nav-item');
    const tabContents = document.querySelectorAll('.tab-content');
    const toggleThemeBtn = document.getElementById('theme-toggle');
    const currentTabTitle = document.getElementById('current-tab-title');

    // Ticket Elements
    const ticketListEl = document.getElementById('ticket-items-container');
    const btnNewTicket = document.getElementById('btn-new-ticket');
    const modalNewTicket = document.getElementById('modal-new-ticket');
    const modalBackdrop = document.getElementById('modal-backdrop');
    const btnCancelTicket = document.getElementById('btn-cancel-ticket');
    const btnSaveTicket = document.getElementById('btn-save-ticket');

    // Workspace Elements
    const ticketEmptyState = document.getElementById('ticket-empty-state');
    const ticketWorkspace = document.getElementById('ticket-workspace');
    const wsTabBtns = document.querySelectorAll('.ws-tab-btn');
    const wsContents = document.querySelectorAll('.ws-content');
    const searchInput = document.getElementById('ticket-search-input');

    // History and RAG
    const fileInput = document.getElementById('file-input');
    const dropZone = document.getElementById('drop-zone');
    const uploadStatus = document.getElementById('upload-status');
    const fileList = document.getElementById('file-list');

    // --- Core Navigation (Sidebar) ---
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            // Allow config/system tabs to act normally
            if (item.classList.contains('config-nav-item')) {
                // Clear active states on tickets
                document.querySelectorAll('.ticket-nav-item').forEach(t => t.classList.remove('active'));

                navItems.forEach(nav => nav.classList.remove('active'));
                item.classList.add('active');
                const targetTab = item.getAttribute('data-tab');
                tabContents.forEach(content => {
                    content.classList.remove('active');
                    if (content.id === targetTab) {
                        content.classList.add('active');
                    }
                });
                const tabTitleBadge = document.getElementById('current-tab-title').querySelector('.badge');
                if (tabTitleBadge) tabTitleBadge.innerHTML = item.innerHTML;
            }
        });
    });

    // --- Ticket Modal Logic ---
    if (btnNewTicket) {
        btnNewTicket.addEventListener('click', () => {
            modalNewTicket.style.display = 'block';
            modalBackdrop.style.display = 'block';
        });
    }

    const closeModal = () => {
        modalNewTicket.style.display = 'none';
        modalBackdrop.style.display = 'none';
        document.getElementById('new-ticket-title').value = '';
        document.getElementById('new-ticket-desc').value = '';
    };
    if (btnCancelTicket) btnCancelTicket.addEventListener('click', closeModal);
    if (modalBackdrop) modalBackdrop.addEventListener('click', closeModal);

    // --- Workspace Inner Tabs ---
    wsTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            wsTabBtns.forEach(b => b.classList.remove('active'));
            wsContents.forEach(c => c.style.display = 'none');

            btn.classList.add('active');
            const target = btn.getAttribute('data-wstab');
            const targetEl = document.getElementById(target);
            if (targetEl) {
                targetEl.style.display = 'block';
                targetEl.classList.add('active');
            }
        });
    });

    // --- Ticket CRUD Operations ---
    async function loadTickets(query = '') {
        if (!ticketListEl) return;
        try {
            const endpoint = query ? `/api/tickets/search/${encodeURIComponent(query)}` : '/api/tickets';
            const res = await fetch(endpoint);
            const tickets = await res.json();

            ticketListEl.innerHTML = '';
            if (tickets.length === 0) {
                ticketListEl.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--text-secondary); font-size: 0.9rem;">Chưa có Ticket nào. Tạo cái mới nhé!</div>';
                return;
            }

            tickets.forEach(ticket => {
                let statusBg = 'rgba(0,122,255,0.15)'; // Default Open
                let statusBorder = 'var(--primary)';
                if (ticket.status === 'Done') { statusBg = 'rgba(52,199,89,0.15)'; statusBorder = 'var(--success)'; }
                else if (ticket.status === 'Pending' || ticket.status === 'In Progress') { statusBg = 'rgba(255,204,0,0.15)'; statusBorder = 'var(--warning)'; }

                const a = document.createElement('a');
                a.href = "#";
                a.className = `nav-item ticket-nav-item ${activeTicketId === ticket.id ? 'active' : ''}`;
                a.setAttribute('data-id', ticket.id);
                a.setAttribute('data-bg', statusBg);

                a.style.display = 'block';
                a.style.borderLeft = `4px solid ${statusBorder}`;
                a.style.marginBottom = '6px';

                if (activeTicketId !== ticket.id) {
                    a.style.backgroundColor = statusBg;
                    a.style.color = 'var(--text-primary)';
                }

                a.innerHTML = `
                    <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; font-weight: 600; display: block;">${ticket.title}</span>
                `;

                a.addEventListener('click', (e) => {
                    e.preventDefault();
                    // UI Selection
                    document.querySelectorAll('.ticket-nav-item').forEach(n => {
                        n.classList.remove('active');
                        n.style.backgroundColor = n.getAttribute('data-bg');
                        n.style.color = 'var(--text-primary)';
                    });

                    a.classList.add('active');
                    a.style.backgroundColor = '';
                    a.style.color = '';

                    // Show Workspace Tab
                    tabContents.forEach(content => content.classList.remove('active'));
                    const tbDetail = document.getElementById('tab-ticket-detail');
                    if (tbDetail) tbDetail.classList.add('active');

                    const tabTitleBadge = document.getElementById('current-tab-title').querySelector('.badge');
                    if (tabTitleBadge) tabTitleBadge.innerHTML = `<i class="fa-solid fa-laptop-code"></i> Workspace: ${ticket.title}`;

                    loadTicketWorkspace(ticket.id);
                });

                ticketListEl.appendChild(a);
            });
        } catch (err) {
            ticketListEl.innerHTML = '<div style="color:red; padding:10px;">Lỗi tải Tickets</div>';
        }
    }

    if (searchInput) {
        let debounceTimer;
        searchInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                loadTickets(e.target.value.trim());
            }, 300);
        });
    }

    if (btnSaveTicket) {
        btnSaveTicket.addEventListener('click', async () => {
            const title = document.getElementById('new-ticket-title').value.trim();
            const desc = document.getElementById('new-ticket-desc').value.trim();
            if (!title) return alert("Vui lòng nhập tên Ticket");

            btnSaveTicket.disabled = true;
            btnSaveTicket.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';

            try {
                const res = await fetch('/api/tickets', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title, description: desc })
                });
                if (res.ok) {
                    closeModal();
                    loadTickets();
                } else {
                    alert("Lỗi tạo Ticket");
                }
            } catch (e) {
                alert("Network Error");
            } finally {
                btnSaveTicket.disabled = false;
                btnSaveTicket.innerText = 'Tạo Ticket';
            }
        });
    }

    const btnDeleteTicket = document.getElementById('btn-delete-ticket');
    if (btnDeleteTicket) {
        btnDeleteTicket.addEventListener('click', async () => {
            if (!activeTicketId) return;
            if (!confirm("Bạn có chắc chắn muốn xóa toàn bộ Ticket này cùng Testplan/Testcase của nó?")) return;

            try {
                await fetch(`/api/tickets/${activeTicketId}`, { method: 'DELETE' });
                activeTicketId = null;
                if (ticketEmptyState) ticketEmptyState.style.display = 'flex';
                if (ticketWorkspace) ticketWorkspace.style.display = 'none';
                loadTickets();
            } catch (e) {
                alert("Lỗi khi xóa Ticket");
            }
        });
    }

    const btnSaveTicketDetails = document.getElementById('btn-save-ticket-details');
    if (btnSaveTicketDetails) {
        btnSaveTicketDetails.addEventListener('click', async () => {
            if (!activeTicketId) return;
            const title = document.getElementById('ws-ticket-title').value.trim();
            const desc = document.getElementById('ws-ticket-desc').value.trim();
            const status = document.getElementById('ws-ticket-status').value;
            const comment = document.getElementById('ws-ticket-comment').value.trim();

            btnSaveTicketDetails.disabled = true;
            btnSaveTicketDetails.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';

            try {
                await fetch(`/api/tickets/${activeTicketId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ title, description: desc, status, last_update_comment: comment })
                });
                loadTickets(); // Refresh Sidebar
                // Fetch to just update date
                loadTicketWorkspace(activeTicketId);
            } catch (e) {
                alert("Lỗi khi lưu Ticket");
            } finally {
                btnSaveTicketDetails.disabled = false;
                btnSaveTicketDetails.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Lưu';
            }
        });
    }

    async function loadTicketWorkspace(ticketId) {
        activeTicketId = ticketId;
        if (ticketEmptyState) ticketEmptyState.style.display = 'none';
        if (ticketWorkspace) ticketWorkspace.style.display = 'block';

        // Reset local UI states temporarily
        document.getElementById('ws-ticket-title').innerText = "Đang tải dữ liệu...";

        try {
            const res = await fetch(`/api/tickets/${ticketId}`);
            const data = await res.json();

            document.getElementById('ws-ticket-title').value = data.title;
            document.getElementById('ws-ticket-status').value = data.status || 'Open';
            document.getElementById('ws-ticket-desc').value = data.description || "";
            document.getElementById('ws-ticket-comment').value = data.last_update_comment || "";
            if (data.updated_at) {
                const dateObj = new Date(data.updated_at);
                document.getElementById('ws-ticket-date').innerText = `Lần cuối: ${dateObj.toLocaleString('vi-VN')}`;
            } else {
                document.getElementById('ws-ticket-date').innerText = '';
            }

            // Render Testplans (Just grab the first one if multiple for MVP)
            const tpBox = document.getElementById('ws-testplan-output');
            const tpEdit = document.getElementById('ws-testplan-edit');
            if (data.testplans && data.testplans.length > 0) {
                currentPlanId = data.testplans[0].id;
                tpBox.innerHTML = marked.parse(data.testplans[0].content);
                tpEdit.value = data.testplans[0].content;
            } else {
                currentPlanId = null;
                tpBox.innerHTML = '<div class="empty-state-text">Chưa có Testplan. Bấm "Phân tích tự động" để AI đọc Requirement và sinh plan.</div>';
                tpEdit.value = '';
            }

            // Render Checklists
            renderChecklists(data.checklists);

            // Render Testcases
            renderTestcases(data.testcases);
            const tcBox = document.getElementById('ws-testcases-container');
            if (data.testcases && data.testcases.length > 0) {
                // Group by type simply
                let html = '<ul>';
                data.testcases.forEach(tc => {
                    const icon = tc.type === 'ADHOC' || tc.type === 'Security' || tc.type === 'Edge Case' ? '<i class="fa-solid fa-bug" style="color:var(--warning)"></i>' : '<i class="fa-solid fa-check" style="color:var(--success)"></i>';
                    html += `<li style="margin-bottom: 8px;">${icon} <strong>[${tc.type}]</strong> ${tc.title}</li>`;
                });
                html += '</ul>';
                tcBox.innerHTML = html;
            } else {
                tcBox.innerHTML = '<div class="empty-state-text">Chưa có Testcase nào. Dùng AI để sinh BDD chuẩn hoặc Săn lỗi Ad-hoc.</div>';
            }

        } catch (e) {
            alert("Không thể tải thông tin chi tiết Workspace");
        }
    }

    function renderChecklists(checklists) {
        const container = document.getElementById('ws-checklist-container');
        const progressBar = document.getElementById('checklist-progress');
        if (!container) return;
        container.innerHTML = '';

        if (!checklists || checklists.length === 0) {
            container.innerHTML = '<div class="empty-state-text">Chưa có Checklist nào. Bạn có thể tự thêm hoặc để AI sinh.</div>';
            if (progressBar) progressBar.style.width = '0%';
            return;
        }

        let done = 0;
        checklists.forEach(item => {
            if (item.is_done) done++;

            const div = document.createElement('div');
            div.style.display = 'flex';
            div.style.gap = '12px';
            div.style.alignItems = 'center';
            div.style.padding = '8px 12px';
            div.style.background = 'rgba(0,0,0,0.2)';
            div.style.borderRadius = '6px';
            div.style.border = '1px solid var(--border)';
            div.style.flexWrap = 'wrap';

            // Show timeline string if any
            const timelineStr = item.timeline ? `<span class="badge" style="background: rgba(255,179,64,0.1); color: var(--warning); font-size: 0.75rem;"><i class="fa-regular fa-clock"></i> ${item.timeline}</span>` : '';

            div.innerHTML = `
                <div style="display: flex; align-items: center; gap: 12px; flex-grow: 1; min-width: 60%;">
                    <input type="checkbox" ${item.is_done ? 'checked' : ''} style="cursor: pointer; width: 18px; height: 18px; accent-color: var(--accent);">
                    <div style="flex-grow: 1;">
                        <span style="${item.is_done ? 'text-decoration: line-through; opacity: 0.5;' : ''}">${item.content}</span>
                        <div style="margin-top: 4px;">${timelineStr}</div>
                    </div>
                </div>
                <div style="display: flex; gap: 8px;">
                    <button class="icon-btn btn-delete-cl" style="color: var(--error); background: rgba(255,59,48,0.1);"><i class="fa-solid fa-trash"></i></button>
                </div>
                <!-- Comment Field -->
                <div style="width: 100%; margin-top: 8px; border-top: 1px dashed var(--border); padding-top: 8px;">
                     <input type="text" class="cl-comment" placeholder="Thêm comment lưu ý..." value="${item.comment || ''}" style="width: 100%; padding: 6px; font-size: 0.85rem; background: rgba(0,0,0,0.1); border: 1px solid var(--border); border-radius: 4px; color: var(--text-primary);">
                </div>
            `;

            // Check
            div.querySelector('input[type="checkbox"]').addEventListener('change', async (e) => {
                await fetch(`/api/tickets/checklists/${item.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ is_done: e.target.checked })
                });
                loadTicketWorkspace(activeTicketId); // Re-render to update progress
            });

            // Delete
            div.querySelector('.btn-delete-cl').addEventListener('click', async () => {
                if (!confirm('Xóa item này?')) return;
                await fetch(`/api/tickets/checklists/${item.id}`, { method: 'DELETE' });
                loadTicketWorkspace(activeTicketId);
            });

            // Comment update (debounce)
            let clTimer;
            div.querySelector('.cl-comment').addEventListener('input', (e) => {
                clearTimeout(clTimer);
                clTimer = setTimeout(async () => {
                    await fetch(`/api/tickets/checklists/${item.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ comment: e.target.value })
                    });
                }, 1000);
            });

            container.appendChild(div);
        });

        const pct = Math.round((done / checklists.length) * 100);
        if (progressBar) progressBar.style.width = `${pct}%`;
    }

    // Manual Add Checklist
    const btnAddChecklist = document.getElementById('btn-add-checklist');
    if (btnAddChecklist) {
        btnAddChecklist.addEventListener('click', async () => {
            if (!activeTicketId) return;
            const input = document.getElementById('new-checklist-input');
            const timelineInput = document.getElementById('new-checklist-timeline');
            const val = input.value.trim();
            const timelineVal = timelineInput.value.trim();
            if (!val) return;

            try {
                await fetch(`/api/tickets/${activeTicketId}/checklists`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content: val, timeline: timelineVal })
                });
                input.value = '';
                timelineInput.value = '';
                loadTicketWorkspace(activeTicketId);
            } catch (e) {
                console.error(e);
            }
        });
    }

    // --- Testplan Edit Handlers ---
    const btnEditTestplan = document.querySelector('.edit-ws-btn[data-target="plan_qa"]');
    if (btnEditTestplan) {
        btnEditTestplan.addEventListener('click', () => {
            document.getElementById('ws-testplan-output').style.display = 'none';
            document.getElementById('ws-testplan-edit').style.display = 'block';
            document.getElementById('ws-testplan-save-controls').style.display = 'flex';
        });
    }

    const btnSaveTestplan = document.getElementById('btn-save-testplan');
    if (btnSaveTestplan) {
        btnSaveTestplan.addEventListener('click', async () => {
            const content = document.getElementById('ws-testplan-edit').value;
            if (currentPlanId) {
                await fetch(`/api/tickets/testplans/${currentPlanId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content })
                });
            } else {
                await fetch(`/api/tickets/${activeTicketId}/testplans`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content })
                });
            }
            document.getElementById('ws-testplan-output').style.display = 'block';
            document.getElementById('ws-testplan-edit').style.display = 'none';
            document.getElementById('ws-testplan-save-controls').style.display = 'none';
            loadTicketWorkspace(activeTicketId);
        });
    }

    // --- Stop Generator Logic ---
    document.querySelectorAll('.stop-ws-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const intent = btn.getAttribute('data-target');
            if (fetchControllers[intent]) {
                fetchControllers[intent].abort();
                delete fetchControllers[intent];
                btn.style.display = 'none'; // hide stop button
            }
        });
    });

    // --- Testcases Manual Handling ---
    const btnToggleAddTc = document.getElementById('btn-add-testcase-manual');
    const formManualTc = document.getElementById('ws-manual-tc-form');
    if (btnToggleAddTc) {
        btnToggleAddTc.addEventListener('click', () => {
            formManualTc.style.display = formManualTc.style.display === 'none' ? 'block' : 'none';
        });
    }

    document.getElementById('btn-cancel-manual-tc')?.addEventListener('click', () => {
        formManualTc.style.display = 'none';
    });

    document.getElementById('btn-save-manual-tc')?.addEventListener('click', async () => {
        if (!activeTicketId) return;
        const title = document.getElementById('manual-tc-title').value.trim();
        const type = document.getElementById('manual-tc-type').value;
        const steps = document.getElementById('manual-tc-steps').value.trim();
        const expected = document.getElementById('manual-tc-expected').value.trim();

        if (!title || !steps) return alert("Vui lòng nhập đủ Title và Steps");

        await fetch(`/api/tickets/${activeTicketId}/testcases`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, test_type: type, precondition: '', steps, expected_result: expected })
        });

        formManualTc.style.display = 'none';
        document.getElementById('manual-tc-title').value = '';
        document.getElementById('manual-tc-steps').value = '';
        document.getElementById('manual-tc-expected').value = '';
        loadTicketWorkspace(activeTicketId);
    });

    function renderTestcases(testcases) {
        const tcBox = document.getElementById('ws-testcases-container');
        if (!tcBox) return;
        if (!testcases || testcases.length === 0) {
            tcBox.innerHTML = '<div class="empty-state-text">Chưa có Testcase nào. Dùng AI để sinh BDD chuẩn hoặc Săn lỗi Ad-hoc.</div>';
            return;
        }

        tcBox.innerHTML = '';
        testcases.forEach(tc => {
            const icon = tc.type === 'ADHOC' || tc.type === 'Edge Case' || tc.type === 'Security' ? '<i class="fa-solid fa-bug" style="color:var(--warning)"></i>' : '<i class="fa-solid fa-check" style="color:var(--success)"></i>';
            const div = document.createElement('div');
            div.className = 'custom-card';
            div.style.padding = '16px';
            div.style.background = 'rgba(0,0,0,0.1)';
            div.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                    <div>
                        <h4 style="margin: 0; font-size: 1.1rem;">${icon} [${tc.type}] ${tc.title}</h4>
                    </div>
                    <div style="display: flex; gap: 8px;">
                        <button class="icon-btn btn-edit-tc" data-id="${tc.id}" style="color: var(--primary); background: rgba(0,122,255,0.1);"><i class="fa-solid fa-edit"></i></button>
                        <button class="icon-btn btn-delete-tc" data-id="${tc.id}" style="color: var(--error); background: rgba(255,59,48,0.1);"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <!-- Steps Markdown -->
                <div style="font-size: 0.9rem; background: rgba(0,0,0,0.15); padding: 12px; border-radius: 6px; margin-bottom: 8px;">
                    <strong>Steps:</strong><br>
                    ${marked.parse(tc.steps || '*No steps provided.*')}
                </div>
                <!-- Expected Markdown -->
                <div style="font-size: 0.9rem; background: rgba(52,199,89,0.05); border: 1px solid rgba(52,199,89,0.2); padding: 12px; border-radius: 6px; margin-bottom: 8px;">
                    <strong style="color: var(--success);">Expected Result:</strong><br>
                    ${marked.parse(tc.expected || '*No expected result.*')}
                </div>
                <!-- Comment -->
                <div style="margin-top: 8px;">
                    <input type="text" class="tc-comment" data-id="${tc.id}" placeholder="Thêm comment..." value="${tc.comment || ''}" style="width: 100%; padding: 6px; font-size: 0.85rem; background: rgba(0,0,0,0.1); border: 1px dashed var(--border); border-radius: 4px; color: var(--text-primary);">
                </div>
            `;

            // Delete TC
            div.querySelector('.btn-delete-tc').addEventListener('click', async () => {
                if (!confirm('Xóa Testcase này?')) return;
                await fetch(`/api/tickets/testcases/${tc.id}`, { method: 'DELETE' });
                loadTicketWorkspace(activeTicketId);
            });

            // Edit TC
            div.querySelector('.btn-edit-tc').addEventListener('click', () => {
                div.innerHTML = `
                    <div style="padding: 12px; background: rgba(0,0,0,0.2); border-radius: 8px;">
                        <input type="text" id="edit-tc-title-${tc.id}" value="${tc.title}" style="width: 100%; margin-bottom: 8px; padding: 8px; font-size: 1rem; font-weight: bold; background: rgba(0,0,0,0.1); border: 1px solid var(--border); border-radius: 4px; color: var(--text-primary); outline: none;">
                        <textarea id="edit-tc-steps-${tc.id}" style="width: 100%; height: 100px; margin-bottom: 8px; padding: 8px; font-size: 0.9rem; background: rgba(0,0,0,0.1); border: 1px solid var(--border); border-radius: 4px; color: var(--text-primary); outline: none; resize: vertical;">${tc.steps || ''}</textarea>
                        <textarea id="edit-tc-expected-${tc.id}" style="width: 100%; height: 60px; margin-bottom: 12px; padding: 8px; font-size: 0.9rem; background: rgba(52,199,89,0.05); border: 1px solid rgba(52,199,89,0.5); border-radius: 4px; color: var(--text-primary); outline: none; resize: vertical;">${tc.expected || ''}</textarea>
                        <div style="display: flex; gap: 8px; justify-content: flex-end;">
                            <button class="primary-btn btn-save-edit-tc" data-id="${tc.id}" style="background: var(--success);"><i class="fa-solid fa-save"></i> Lưu</button>
                            <button class="secondary-btn btn-cancel-edit-tc" data-id="${tc.id}"><i class="fa-solid fa-times"></i> Hủy</button>
                        </div>
                    </div>
                `;

                div.querySelector('.btn-cancel-edit-tc').addEventListener('click', () => {
                    loadTicketWorkspace(activeTicketId);
                });

                div.querySelector('.btn-save-edit-tc').addEventListener('click', async () => {
                    const updatedTitle = document.getElementById(`edit-tc-title-${tc.id}`).value;
                    const updatedSteps = document.getElementById(`edit-tc-steps-${tc.id}`).value;
                    const updatedExpected = document.getElementById(`edit-tc-expected-${tc.id}`).value;

                    await fetch(`/api/tickets/testcases/${tc.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            title: updatedTitle,
                            steps: updatedSteps,
                            expected_result: updatedExpected
                        })
                    });
                    loadTicketWorkspace(activeTicketId);
                });
            });

            // Comment update (debounce)
            let tcTimer;
            div.querySelector('.tc-comment').addEventListener('input', (e) => {
                clearTimeout(tcTimer);
                tcTimer = setTimeout(async () => {
                    await fetch(`/api/tickets/testcases/${tc.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ comment: e.target.value })
                    });
                }, 1000);
            });

            tcBox.appendChild(div);
        });
    }


    // --- Theme Toggle ---
    const themeToggle = document.getElementById('theme-toggle');
    themeToggle.addEventListener('click', () => {
        const isDark = document.body.getAttribute('data-theme') === 'dark';
        if (isDark) {
            document.body.removeAttribute('data-theme');
            themeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
        } else {
            document.body.setAttribute('data-theme', 'dark');
            themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
        }
    });

    if (dropZone) {
        dropZone.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault(); dropZone.classList.remove('dragover');
            if (e.dataTransfer.files.length) handleFileUpload(e.dataTransfer.files[0]);
        });
        fileInput.addEventListener('change', () => {
            if (fileInput.files.length) handleFileUpload(fileInput.files[0]);
        });
    }

    async function handleFileUpload(file) {
        dropZone.style.display = 'none';
        uploadStatus.classList.remove('hidden');

        const formData = new FormData();
        formData.append("file", file);

        try {
            const response = await fetch('/api/upload', { method: 'POST', body: formData });
            const data = await response.json();

            const emptyState = fileList.querySelector('.empty-state');
            if (emptyState) emptyState.remove();

            const li = document.createElement('li');
            const iconColor = response.ok ? 'var(--success)' : 'var(--error)';
            const iconClass = response.ok ? 'fa-file-circle-check' : 'fa-triangle-exclamation';
            li.innerHTML = `<i class="fa-solid ${iconClass}" style="color:${iconColor}"></i> 
                            <div>
                                <strong>${file.name}</strong>
                                <div style="font-size: 0.8rem; color: var(--text-secondary);">${data.message}</div>
                            </div>`;
            fileList.appendChild(li);
        } catch (err) {
            console.error(err);
        } finally {
            dropZone.style.display = 'flex';
            uploadStatus.classList.add('hidden');
            fileInput.value = '';
        }
    }

    // --- Load Data on Boot ---
    loadTickets();

    // --- Generate Engine UI Control (Workspace Integration) ---
    const generateWsBtns = document.querySelectorAll('.generate-ws-btn');
    generateWsBtns.forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!activeTicketId) return alert("Vui lòng chọn hoặc tạo một Ticket trước.");

            const intent = btn.getAttribute('data-intent'); // plan_qa, analyze_req, design_tc, adhoc_tc
            const ticketTitle = document.getElementById('ws-ticket-title').innerText;
            const ticketDesc = document.getElementById('ws-ticket-desc').innerText;

            // Build the prompt context based on the current ticket
            const contextText = `Ticket: ${ticketTitle}\nMô tả Requirement: ${ticketDesc}`;

            // Find specific Stop button
            const stopBtn = btn.parentElement.querySelector(`.stop-ws-btn[data-target="${intent}"]`);

            // Lock UI
            btn.disabled = true;
            const originalBtnHTML = btn.innerHTML;
            btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Xử lý...`;
            if (stopBtn) stopBtn.style.display = 'inline-block';

            // AbortController setup
            const controller = new AbortController();
            fetchControllers[intent] = controller;

            // Determine output element based on intent
            let outputEl = null;
            if (intent === 'plan_qa') outputEl = document.getElementById('ws-testplan-output');
            if (intent === 'analyze_req') outputEl = document.getElementById('ws-checklist-raw-output');
            if (intent === 'design_tc' || intent === 'adhoc_tc') {
                outputEl = document.createElement('div');
                outputEl.className = 'custom-card temporary-tc-output';
                const tcBox = document.getElementById('ws-testcases-container');
                tcBox.prepend(outputEl); // Show temp loading at top
            }

            if (outputEl) {
                if (intent === 'analyze_req') outputEl.style.display = 'block';
                outputEl.innerHTML = `
                    <div class="empty-state-text" style="flex-direction: column; gap: 16px;">
                        <i class="fa-solid fa-brain fa-beat-fade" style="font-size: 2rem; color: var(--accent);"></i>
                        AI đang trích xuất dữ liệu đa luồng cho "${ticketTitle}". Vui lòng đợi từ 10 - 20s...
                    </div>`;
            }

            try {
                // We send the intent explicitly so the dispatcher uses the right Agent
                const response = await fetch('/api/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ content: contextText, source: 'web', intent_override: intent }),
                    signal: controller.signal
                });

                const data = await response.json();
                const aiResultRaw = data.reply;

                if (outputEl && intent !== 'design_tc' && intent !== 'adhoc_tc') {
                    outputEl.innerHTML = marked.parse(aiResultRaw);
                }

                // --- POST PROCESSING & SAVING TO DB ---
                if (intent === 'plan_qa') {
                    // Update Testplan in DB
                    if (currentPlanId) {
                        await fetch(`/api/tickets/testplans/${currentPlanId}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ content: aiResultRaw })
                        });
                    } else {
                        await fetch(`/api/tickets/${activeTicketId}/testplans`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ content: aiResultRaw })
                        });
                    }
                    loadTicketWorkspace(activeTicketId);
                }

                if (intent === 'design_tc' || intent === 'adhoc_tc') {
                    // Automatically save a stub testcase record in DB for the Ticket
                    const tcType = intent === 'adhoc_tc' ? 'Edge Case' : 'BDD';
                    await fetch(`/api/tickets/${activeTicketId}/testcases`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            title: `Generated ${tcType} Suite`,
                            test_type: tcType,
                            steps: aiResultRaw,
                            expected_result: "Check output details"
                        })
                    });
                    // Refresh current workspace quietly to show the new TC badge
                    loadTicketWorkspace(activeTicketId);
                }

                if (intent === 'analyze_req') {
                    // Quick parse logic for Checklists: find lines starting with `- [ ]` or just `- `
                    const lines = aiResultRaw.split('\n');
                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (trimmed.startsWith('- [ ]') || trimmed.startsWith('- ')) {
                            let cleanContent = trimmed.replace('- [ ]', '').replace('-', '').trim();
                            if (cleanContent) {
                                await fetch(`/api/tickets/${activeTicketId}/checklists`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ content: cleanContent, timeline: "TBD" })
                                });
                            }
                        }
                    }
                    loadTicketWorkspace(activeTicketId);
                }

            } catch (error) {
                if (error.name === 'AbortError') {
                    if (outputEl) outputEl.innerHTML = `<p style="color:var(--warning);"><i class="fa-solid fa-ban"></i> Đã dừng AI.</p>`;
                } else {
                    if (outputEl) outputEl.innerHTML = `<p style="color:var(--error);"><i class="fa-solid fa-triangle-exclamation"></i> Lỗi hệ thống: ${error.message}</p>`;
                    else alert(`Lỗi hệ thống: ${error.message}`);
                }
            } finally {
                // Unlock UI
                btn.disabled = false;
                btn.innerHTML = originalBtnHTML;
                if (stopBtn) stopBtn.style.display = 'none';
                delete fetchControllers[intent];
            }
        });
    });

    // --- Container Controls ---
    const containerListEl = document.getElementById('container-control-list');
    const refreshContainersBtn = document.getElementById('btn-refresh-containers');

    async function fetchContainers() {
        if (!containerListEl) return;

        containerListEl.innerHTML = `<tr><td colspan="3" style="text-align: center; padding: 20px;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải...</td></tr>`;

        try {
            const response = await fetch('/api/containers');
            const data = await response.json();

            if (response.ok && data.containers) {
                renderContainers(data.containers);
            } else {
                throw new Error(data.message || "Failed to fetch containers");
            }
        } catch (error) {
            containerListEl.innerHTML = `<tr><td colspan="3" style="text-align: center; padding: 20px; color: var(--error);"><i class="fa-solid fa-triangle-exclamation"></i> Lỗi kết nối Podman: ${error.message}</td></tr>`;
        }
    }

    function renderContainers(containers) {
        containerListEl.innerHTML = '';
        if (containers.length === 0) {
            containerListEl.innerHTML = `<tr><td colspan="3" style="text-align: center; padding: 20px; color: var(--text-secondary);">Máy chủ chưa cài đặt Container nào.</td></tr>`;
            return;
        }

        containers.forEach(c => {
            const tr = document.createElement('tr');
            tr.style.borderBottom = "1px solid var(--border)";

            const isRun = c.status === "Running";

            tr.innerHTML = `
                <td style="padding: 12px 8px; font-weight: 500;">
                    ${c.name}
                    <div style="font-size: 0.75rem; color: var(--text-secondary); font-weight: normal;">${c.image}</div>
                </td>
                <td style="padding: 12px 8px;">
                    <span style="color: ${c.status_color}; font-weight: 600; display: flex; align-items: center; gap: 6px;">
                        <div class="status-indicator ${isRun ? 'online' : ''}" style="${!isRun ? 'background-color: var(--error);' : ''}"></div>
                        ${c.status}
                    </span>
                </td>
                <td style="padding: 12px 8px; text-align: right;">
                    <div style="display: flex; gap: 8px; justify-content: flex-end;">
                        ${isRun ?
                    `<button class="btn-ctrl btn-stop action-btn" data-action="stop" data-name="${c.name}" style="background: rgba(255,59,48,0.1); color: var(--error); border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer;"><i class="fa-solid fa-stop"></i> Stop</button>
                             <button class="btn-ctrl btn-restart action-btn" data-action="restart" data-name="${c.name}" style="background: rgba(255,179,64,0.1); color: var(--warning); border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer;"><i class="fa-solid fa-rotate-right"></i> Restart</button>`
                    :
                    `<button class="btn-ctrl btn-start action-btn" data-action="start" data-name="${c.name}" style="background: rgba(52,199,89,0.1); color: var(--success); border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer;"><i class="fa-solid fa-play"></i> Start</button>
                             <button class="btn-ctrl btn-restart action-btn" data-action="restart" data-name="${c.name}" style="background: rgba(255,179,64,0.1); color: var(--warning); border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer;"><i class="fa-solid fa-rotate-right"></i> Restart</button>`
                }
                    </div>
                </td>
            `;
            containerListEl.appendChild(tr);
        });

        // Add event listeners to buttons
        const actionBtns = containerListEl.querySelectorAll('.action-btn');
        actionBtns.forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const action = btn.getAttribute('data-action');
                const name = btn.getAttribute('data-name');

                btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Wait`;
                btn.disabled = true;

                try {
                    const response = await fetch(`/api/containers/${action}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ container_name: name })
                    });

                    if (response.ok) {
                        setTimeout(fetchContainers, 500); // UI refetch
                    } else {
                        const data = await response.json();
                        alert(`Lỗi thực thi lệnh: ${data.message}`);
                        fetchContainers();
                    }
                } catch (error) {
                    alert(`Không thể kết nối Backend API: ${error.message}`);
                    fetchContainers();
                }
            });
        });
    }

    if (refreshContainersBtn) {
        refreshContainersBtn.addEventListener('click', fetchContainers);
    }

    // Initial fetch when tab Config is opened
    const configTabBtn = document.querySelector('.nav-item[data-tab="tab-config"]');
    if (configTabBtn) {
        configTabBtn.addEventListener('click', () => {
            // Only fetch if it hasn't been fetched yet to save resources, but we can also just fetch every time
            fetchContainers();
        });
    }

});
