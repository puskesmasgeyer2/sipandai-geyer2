
/* =========================================================
   SIPANDAI - MODUL TATA USAHA
   SURAT MASUK DAN SURAT KELUAR
   Backend: Supabase
   ========================================================= */

(function () {
    "use strict";

    let dbClient = null;
    let profile = null;
    let permissions = [];

    let letters = [];
    let activeType = "semua";
    let searchText = "";
    let activeStatus = "semua";
    let currentPage = 1;
    const pageSize = 10;

    const ROOT_ID = "tuApp";

   
// =====================================================
// KONFIGURASI LAMPIRAN SURAT
// =====================================================

const TU_STORAGE_BUCKET = "sipandai-documents";

const TU_MAX_FILE_SIZE = 10 * 1024 * 1024;

const TU_ALLOWED_TYPES = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/jpeg",
    "image/png"
];

const TU_ALLOWED_EXTENSIONS = [
    "pdf", "doc", "docx",
    "xls", "xlsx", "jpg", "jpeg", "png"
];


    const TYPES = {
        masuk: "Surat Masuk",
        keluar: "Surat Keluar"
    };

    const STATUSES = [
        "draft",
        "terdaftar",
        "didisposisikan",
        "selesai",
        "diarsipkan"
    ];

    const PRIORITIES = [
        "rendah",
        "normal",
        "tinggi",
        "segera"
    ];

    function el(id) {
        return document.getElementById(id);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(
            /[&<>"']/g,
            c => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[c]
        );
    }

    function can(permission) {
        return permissions.includes("*") ||
               permissions.includes(permission);
    }

    function dateNow() {
        const d = new Date();
        const offset = d.getTimezoneOffset();
        return new Date(d.getTime() - offset * 60000)
            .toISOString().slice(0, 10);
    }

    function formatDate(value) {
        if (!value) return "-";

        return new Date(value + "T00:00:00")
            .toLocaleDateString("id-ID", {
                day: "2-digit",
                month: "long",
                year: "numeric"
            });
    }

    function formatStatus(status) {
        const labels = {
            draft: "Draft",
            terdaftar: "Terdaftar",
            didisposisikan: "Didisposisikan",
            selesai: "Selesai",
            diarsipkan: "Diarsipkan"
        };

        return labels[status] || status;
    }

    function notify(message, type = "success") {
        const box = el("tuNotification");
        if (!box) return;

        box.textContent = message;
        box.className = "tu-notification " + type;
        box.style.display = "block";

        setTimeout(() => {
            if (box) box.style.display = "none";
        }, 4000);
    }

    /* =====================================================
       TAMPILAN UTAMA
    ===================================================== */

    function render() {
        const root = el(ROOT_ID);
        if (!root) return;

        root.innerHTML = `
            <div class="tu-container">

                <div class="tu-header">
                    <div>
                        <span class="tu-eyebrow">
                            ADMINISTRASI DAN PERSURATAN
                        </span>
                        <h2>Modul Tata Usaha</h2>
                        <p>
                            Pengelolaan surat masuk dan surat keluar
                            UPTD Puskesmas Geyer 2.
                        </p>
                    </div>

                    <button class="tu-btn tu-btn-primary"
                        id="tuAddButton"
                        ${can("tu.letters.create") ? "" : "disabled"}>
                        + Tambah Surat
                    </button>
                </div>

                <div id="tuNotification"
                    class="tu-notification"
                    style="display:none"></div>

                <div class="tu-stats">

                    <div class="tu-stat">
                        <span>Total Surat</span>
                        <strong id="tuTotal">0</strong>
                    </div>

                    <div class="tu-stat">
                        <span>Surat Masuk</span>
                        <strong id="tuMasuk">0</strong>
                    </div>

                    <div class="tu-stat">
                        <span>Surat Keluar</span>
                        <strong id="tuKeluar">0</strong>
                    </div>

                    <div class="tu-stat">
                        <span>Perlu Tindak Lanjut</span>
                        <strong id="tuPending">0</strong>
                    </div>

                </div>

                <div class="tu-panel">

                    <div class="tu-tabs">
                        <button class="tu-tab active"
                            data-type="semua">
                            Semua Surat
                        </button>

                        <button class="tu-tab"
                            data-type="masuk">
                            Surat Masuk
                        </button>

                        <button class="tu-tab"
                            data-type="keluar">
                            Surat Keluar
                        </button>
                    </div>

                    <div class="tu-toolbar">

                        <input
                            type="search"
                            id="tuSearch"
                            placeholder="Cari nomor surat, perihal, pengirim..."
                        />

                        <select id="tuStatusFilter">
                            <option value="semua">
                                Semua Status
                            </option>
                            ${STATUSES.map(s => `
                                <option value="${s}">
                                    ${formatStatus(s)}
                                </option>
                            `).join("")}
                        </select>

                        <button class="tu-btn tu-btn-light"
                            id="tuRefresh">
                            ↻ Muat Ulang
                        </button>

                    </div>

                    <div class="tu-table-wrap">

                        <table class="tu-table">

                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Jenis</th>
                                    <th>Nomor Surat</th>
                                    <th>Tanggal</th>
                                    <th>Perihal</th>
                                    <th>Prioritas</th>
                                    <th>Status</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>

                            <tbody id="tuTableBody">
                                <tr>
                                    <td colspan="8">
                                        Memuat data surat...
                                    </td>
                                </tr>
                            </tbody>

                        </table>

                    </div>

                    <div class="tu-pagination">
                        <span id="tuPageInfo"></span>

                        <div>
                            <button class="tu-btn tu-btn-light"
                                id="tuPrev">
                                ← Sebelumnya
                            </button>

                            <button class="tu-btn tu-btn-light"
                                id="tuNext">
                                Berikutnya →
                            </button>
                        </div>
                    </div>

                </div>

                <div id="tuModal" class="tu-modal"
                    style="display:none">

                    <div class="tu-modal-card">
                        <div class="tu-modal-header">
                            <h3 id="tuModalTitle">
                                Tambah Surat
                            </h3>
                            <button type="button"
                                id="tuCloseModal"
                                class="tu-close">
                                ×
                            </button>
                        </div>

                        <div id="tuModalBody"></div>
                    </div>

                </div>

            </div>
        `;

        bindEvents();
        updateStatistics();
        renderTable();
    }

    /* =====================================================
       STATISTIK
    ===================================================== */

    function updateStatistics() {
        const total = letters.length;

        const masuk = letters.filter(
            x => x.letter_type === "masuk"
        ).length;

        const keluar = letters.filter(
            x => x.letter_type === "keluar"
        ).length;

        const pending = letters.filter(
            x => [
                "terdaftar",
                "didisposisikan"
            ].includes(x.status)
        ).length;

        el("tuTotal").textContent = total;
        el("tuMasuk").textContent = masuk;
        el("tuKeluar").textContent = keluar;
        el("tuPending").textContent = pending;
    }

    /* =====================================================
       FILTER DAN PENCARIAN
    ===================================================== */

    function getFilteredLetters() {
        return letters.filter(letter => {

            const matchType =
                activeType === "semua" ||
                letter.letter_type === activeType;

            const matchStatus =
                activeStatus === "semua" ||
                letter.status === activeStatus;

            const keyword = searchText.toLowerCase();

            const matchSearch = [
                letter.letter_number,
                letter.subject,
                letter.sender,
                letter.recipient,
                letter.classification
            ].some(value =>
                String(value || "")
                    .toLowerCase()
                    .includes(keyword)
            );

            return matchType && matchStatus && matchSearch;
        });
    }

    /* =====================================================
       TABEL SURAT
    ===================================================== */

    function renderTable() {
        const tbody = el("tuTableBody");
        if (!tbody) return;

        const filtered = getFilteredLetters();

        const totalPages = Math.max(
            1,
            Math.ceil(filtered.length / pageSize)
        );

        currentPage = Math.min(currentPage, totalPages);

        const start = (currentPage - 1) * pageSize;

        const rows = filtered.slice(
            start,
            start + pageSize
        );

        if (!rows.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="tu-empty">
                        Belum ada surat pada kategori ini.
                    </td>
                </tr>
            `;
        } else {
            tbody.innerHTML = rows.map((letter, index) => {

                const priorityClass =
                    "priority-" + letter.priority;

                const statusClass =
                    "status-" + letter.status;

                return `
                    <tr>
                        <td>${start + index + 1}</td>

                        <td>
                            <span class="tu-type">
                                ${TYPES[letter.letter_type]}
                            </span>
                        </td>

                        <td>
                            ${escapeHTML(
                                letter.letter_number || "-"
                            )}
                        </td>

                        <td>
                            ${formatDate(letter.letter_date)}
                        </td>

                        <td class="tu-subject">
                            ${escapeHTML(letter.subject)}
                        </td>

                        <td>
                            <span class="tu-badge ${priorityClass}">
                                ${escapeHTML(letter.priority)}
                            </span>
                        </td>

                        <td>
                            <span class="tu-badge ${statusClass}">
                                ${escapeHTML(
                                    formatStatus(letter.status)
                                )}
                            </span>
                        </td>

                        <td>
                            <div class="tu-actions">

                                <button
                                    class="tu-action detail"
                                    data-action="detail"
                                    data-id="${letter.id}">
                                    Detail
                                </button>

                                ${can("tu.letters.update") ? `
                                    <button
                                        class="tu-action edit"
                                        data-action="edit"
                                        data-id="${letter.id}">
                                        Edit
                                    </button>
                                ` : ""}

                                ${can("tu.letters.delete") ? `
                                    <button
                                        class="tu-action delete"
                                        data-action="delete"
                                        data-id="${letter.id}">
                                        Hapus
                                    </button>
                                ` : ""}

                            </div>
                        </td>
                    </tr>
                `;
            }).join("");
        }

        el("tuPageInfo").textContent =
            `Halaman ${currentPage} dari ${totalPages} | ${filtered.length} surat`;

        el("tuPrev").disabled = currentPage <= 1;
        el("tuNext").disabled = currentPage >= totalPages;
    }

    /* =====================================================
       AMBIL DATA DARI SUPABASE
    ===================================================== */

    async function loadLetters() {
        const tbody = el("tuTableBody");

        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8">Mengambil data dari Supabase...</td>
                </tr>
            `;
        }

        try {
            const { data, error } = await dbClient
                .from("tu_letters")
                .select("*")
                .order("created_at", {
                    ascending: false
                })
                .limit(1000);

            if (error) throw error;

            letters = data || [];

            updateStatistics();
            renderTable();

        } catch (error) {
            console.error("TU load:", error);

            if (tbody) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="8" class="tu-error">
                            ${escapeHTML(error.message)}
                        </td>
                    </tr>
                `;
            }

            notify(
                "Gagal mengambil data surat: " + error.message,
                "error"
            );
        }
    }

   
/* =====================================================
   MANAJEMEN LAMPIRAN SURAT
===================================================== */

function validateAttachment(file) {

    const extension = file.name
        .split(".")
        .pop()
        .toLowerCase();

    if (!TU_ALLOWED_EXTENSIONS.includes(extension)) {
        throw new Error(
            "Format file tidak diperbolehkan: " + file.name
        );
    }

    if (!TU_ALLOWED_TYPES.includes(file.type)) {
        throw new Error(
            "Jenis file tidak sesuai: " + file.name
        );
    }

    if (file.size > TU_MAX_FILE_SIZE) {
        throw new Error(
            "Ukuran file melebihi 10 MB: " + file.name
        );
    }

    if (file.size === 0) {
        throw new Error("File kosong: " + file.name);
    }
}


async function uploadLetterAttachments(letter, files) {

    if (!files || !files.length) return [];

    const { data: authData, error: authError } =
        await dbClient.auth.getUser();

    if (authError) throw authError;

    const user = authData?.user;

    if (!user) {
        throw new Error("Sesi pengguna tidak ditemukan.");
    }

    const folder = letter.letter_type === "masuk"
        ? "surat-masuk"
        : "surat-keluar";

    const uploaded = [];

    for (const file of files) {

        validateAttachment(file);

        const safeName = file.name
            .replace(/[^a-zA-Z0-9._-]/g, "_");

        const uniqueName =
            Date.now() + "_" +
            crypto.randomUUID() + "_" +
            safeName;

        const storagePath =
            folder + "/" +
            letter.id + "/" +
            uniqueName;

        // 1. UPLOAD FILE KE STORAGE

        const { error: uploadError } = await dbClient
            .storage
            .from(TU_STORAGE_BUCKET)
            .upload(storagePath, file, {
                cacheControl: "3600",
                upsert: false,
                contentType: file.type
            });

        if (uploadError) throw uploadError;

        // 2. SIMPAN METADATA KE DATABASE

        const metadata = {
            letter_id: letter.id,
            file_name: file.name,
            storage_bucket: TU_STORAGE_BUCKET,
            storage_path: storagePath,
            mime_type: file.type,
            file_size: file.size,
            uploaded_by: user.id
        };

        const { data, error: metadataError } =
            await dbClient
                .from("tu_letter_attachments")
                .insert(metadata)
                .select()
                .single();

        // Jika metadata gagal, hapus file yang baru diupload.

        if (metadataError) {

            await dbClient
                .storage
                .from(TU_STORAGE_BUCKET)
                .remove([storagePath]);

            throw metadataError;
        }

        uploaded.push(data);
    }

    return uploaded;
}


// =====================================================
// AMBIL DAFTAR LAMPIRAN
// =====================================================

async function getLetterAttachments(letterId) {

    const { data, error } = await dbClient
        .from("tu_letter_attachments")
        .select("*")
        .eq("letter_id", letterId)
        .order("created_at", {
            ascending: true
        });

    if (error) throw error;

    return data || [];
}


// =====================================================
// LIHAT / UNDUH LAMPIRAN
// =====================================================

async function openLetterAttachment(attachment, download = false) {

    try {

        const bucket =
            attachment.storage_bucket || TU_STORAGE_BUCKET;

        const { data, error } = await dbClient
            .storage
            .from(bucket)
            .createSignedUrl(
                attachment.storage_path,
                60,
                download
                    ? { download: attachment.file_name }
                    : {}
            );

        if (error) throw error;

        if (!data?.signedUrl) {
            throw new Error("Link dokumen tidak berhasil dibuat.");
        }

        const link = document.createElement("a");

        link.href = data.signedUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";

        if (download) {
            link.download = attachment.file_name;
        }

        document.body.appendChild(link);
        link.click();
        link.remove();

    } catch (error) {

        console.error("TU attachment:", error);

        notify(
            "Gagal membuka dokumen: " + error.message,
            "error"
        );
    }
}


// =====================================================
// HAPUS SATU LAMPIRAN
// =====================================================

async function deleteLetterAttachment(attachment) {

    if (!can("tu.letters.delete")) {
        notify(
            "Anda tidak memiliki izin menghapus lampiran.",
            "error"
        );
        return;
    }

    const approved = confirm(
        "Hapus lampiran berikut?\n\n" +
        attachment.file_name +
        "\n\nFile akan dihapus dari Storage."
    );

    if (!approved) return;

    try {

        const bucket =
            attachment.storage_bucket || TU_STORAGE_BUCKET;

        // Hapus file fisik terlebih dahulu.

        const { error: storageError } = await dbClient
            .storage
            .from(bucket)
            .remove([attachment.storage_path]);

        if (storageError) throw storageError;

        // Hapus metadata setelah file berhasil dihapus.

        const { error: dbError } = await dbClient
            .from("tu_letter_attachments")
            .delete()
            .eq("id", attachment.id);

        if (dbError) {
            throw new Error(
                "File Storage sudah dihapus, tetapi metadata gagal dihapus: " +
                dbError.message
            );
        }

        notify("Lampiran berhasil dihapus.");

        const letterId = attachment.letter_id;

        await showDetail(letterId);

    } catch (error) {

        console.error("TU delete attachment:", error);

        notify(
            "Gagal menghapus lampiran: " + error.message,
            "error"
        );
    }
}

   /* =====================================================
       FORM TAMBAH / EDIT
    ===================================================== */

    function openForm(letter = null) {

        const isEdit = Boolean(letter);

        if (!isEdit && !can("tu.letters.create")) {
            notify("Anda tidak memiliki izin menambah surat.", "error");
            return;
        }

        if (isEdit && !can("tu.letters.update")) {
            notify("Anda tidak memiliki izin mengedit surat.", "error");
            return;
        }

        el("tuModalTitle").textContent =
            isEdit ? "Edit Data Surat" : "Tambah Surat Baru";

        el("tuModalBody").innerHTML = `
            <form id="tuLetterForm">

                <div class="tu-form-grid">

                    <div class="tu-field">
                        <label>Jenis Surat *</label>
                        <select name="letter_type" required>
                            <option value="masuk"
                                ${letter?.letter_type === "masuk" ? "selected" : ""}>
                                Surat Masuk
                            </option>
                            <option value="keluar"
                                ${letter?.letter_type === "keluar" ? "selected" : ""}>
                                Surat Keluar
                            </option>
                        </select>
                    </div>

                    <div class="tu-field">
                        <label>Nomor Surat</label>
                        <input name="letter_number"
                            value="${escapeHTML(letter?.letter_number || "")}"
                            placeholder="Masukkan nomor surat">
                    </div>

                    <div class="tu-field">
                        <label>Tanggal Surat *</label>
                        <input type="date" name="letter_date"
                            required
                            value="${escapeHTML(
                                letter?.letter_date || dateNow()
                            )}">
                    </div>

                    <div class="tu-field">
                        <label>Tanggal Diterima</label>
                        <input type="date" name="received_date"
                            value="${escapeHTML(letter?.received_date || "")}">
                    </div>

                    <div class="tu-field">
                        <label>Pengirim</label>
                        <input name="sender"
                            value="${escapeHTML(letter?.sender || "")}"
                            placeholder="Nama instansi/pengirim">
                    </div>

                    <div class="tu-field">
                        <label>Penerima</label>
                        <input name="recipient"
                            value="${escapeHTML(letter?.recipient || "")}"
                            placeholder="Nama instansi/penerima">
                    </div>

                    <div class="tu-field full">
                        <label>Perihal Surat *</label>
                        <input name="subject"
                            required
                            value="${escapeHTML(letter?.subject || "")}"
                            placeholder="Masukkan perihal surat">
                    </div>

                    <div class="tu-field">
                        <label>Klasifikasi</label>
                        <input name="classification"
                            value="${escapeHTML(letter?.classification || "")}"
                            placeholder="Contoh: Kepegawaian">
                    </div>

                    <div class="tu-field">
                        <label>Prioritas</label>
                        <select name="priority">
                            ${PRIORITIES.map(p => `
                                <option value="${p}"
                                    ${(letter?.priority || "normal") === p ? "selected" : ""}>
                                    ${p.charAt(0).toUpperCase() + p.slice(1)}
                                </option>
                            `).join("")}
                        </select>
                    </div>

                    <div class="tu-field">
                        <label>Status</label>
                        <select name="status">
                            ${STATUSES.map(s => `
                                <option value="${s}"
                                    ${(letter?.status || "terdaftar") === s ? "selected" : ""}>
                                    ${formatStatus(s)}
                                </option>
                            `).join("")}
                        </select>
                    </div>

                    <div class="tu-field full">
                        <label>Ringkasan / Keterangan</label>
                        <textarea name="summary"
                            rows="4"
                            placeholder="Keterangan tambahan surat...">${escapeHTML(letter?.summary || "")}</textarea>
                    </div>

                </div>

                
<div class="tu-field full">
    <label>Upload Lampiran Surat</label>

    <input
        type="file"
        name="attachments"
        id="tuAttachments"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
    />

    <small style="
        display:block;
        margin-top:8px;
        color:#64796c;
        line-height:1.6;
    ">
        Format PDF, Word, Excel, JPG, PNG.
        Maksimal 10 MB per file.
        Bisa memilih beberapa file sekaligus.
    </small>
</div>


                <div class="tu-form-footer">

                    <button type="button"
                        class="tu-btn tu-btn-light"
                        id="tuCancelForm">
                        Batal
                    </button>

                    <button type="submit"
                        class="tu-btn tu-btn-primary"
                        id="tuSaveForm">
                        ${isEdit ? "Simpan Perubahan" : "Simpan Surat"}
                    </button>

                </div>

            </form>
        `;

        el("tuModal").style.display = "flex";

        el("tuCancelForm").onclick = closeModal;

        el("tuLetterForm").onsubmit = async function(event) {
            event.preventDefault();

            await saveLetter(
                new FormData(this),
                letter?.id || null
            );
        };
    }

    
/* =====================================================
   SIMPAN SURAT + UPLOAD LAMPIRAN
===================================================== */

async function saveLetter(formData, id = null) {

    const saveButton = el("tuSaveForm");

    saveButton.disabled = true;
    saveButton.textContent = "Menyimpan...";

    try {

        const payload = {
            letter_type: formData.get("letter_type"),
            letter_number: formData.get("letter_number") || null,
            letter_date: formData.get("letter_date"),
            received_date: formData.get("received_date") || null,
            sender: formData.get("sender") || null,
            recipient: formData.get("recipient") || null,
            subject: formData.get("subject").trim(),
            summary: formData.get("summary") || null,
            classification: formData.get("classification") || null,
            priority: formData.get("priority"),
            status: formData.get("status"),
            updated_at: new Date().toISOString()
        };

        if (!payload.subject || !payload.letter_date) {
            throw new Error(
                "Tanggal surat dan perihal wajib diisi."
            );
        }

        const files = formData
            .getAll("attachments")
            .filter(file =>
                file instanceof File && file.size > 0
            );

        // Validasi semua file sebelum menyimpan surat.

        files.forEach(validateAttachment);

        let result;

        if (id) {

            result = await dbClient
                .from("tu_letters")
                .update(payload)
                .eq("id", id)
                .select()
                .single();

        } else {

            const { data: authData, error: authError } =
                await dbClient.auth.getUser();

            if (authError) throw authError;

            const user = authData?.user;

            if (!user) {
                throw new Error("Sesi login tidak ditemukan.");
            }

            payload.created_by = user.id;

            result = await dbClient
                .from("tu_letters")
                .insert(payload)
                .select()
                .single();
        }

        if (result.error) throw result.error;

        const savedLetter = result.data;

        // Upload lampiran setelah data surat berhasil disimpan.

        let attachmentMessage = "";

        if (files.length > 0) {

            try {

                const uploaded =
                    await uploadLetterAttachments(
                        savedLetter,
                        files
                    );

                attachmentMessage =
                    " " + uploaded.length +
                    " lampiran berhasil diunggah.";

            } catch (uploadError) {

                console.error(
                    "TU upload attachment:",
                    uploadError
                );

                attachmentMessage =
                    " Namun upload lampiran gagal: " +
                    uploadError.message;
            }
        }

        closeModal();

        notify(
            (id
                ? "Data surat berhasil diperbarui."
                : "Surat berhasil ditambahkan."
            ) + attachmentMessage,
            attachmentMessage ? "error" : "success"
        );

        await loadLetters();

    } catch (error) {

        console.error("TU save:", error);

        notify(
            "Gagal menyimpan surat: " + error.message,
            "error"
        );

        saveButton.disabled = false;

        saveButton.textContent =
            id ? "Simpan Perubahan" : "Simpan Surat";
    }
}


    
/* =====================================================
   DETAIL SURAT + DAFTAR LAMPIRAN
===================================================== */

async function showDetail(id) {

    const letter = letters.find(x => x.id === id);

    if (!letter) return;

    el("tuModalTitle").textContent = "Detail Surat";

    el("tuModalBody").innerHTML =
        "<p>Sedang mengambil detail surat dan lampiran...</p>";

    el("tuModal").style.display = "flex";

    try {

        const attachments = await getLetterAttachments(id);

        el("tuModalBody").innerHTML = `

            <div class="tu-detail-grid">

                ${[
                    ["Jenis Surat", TYPES[letter.letter_type]],
                    ["Nomor Surat", letter.letter_number],
                    ["Tanggal Surat", formatDate(letter.letter_date)],
                    ["Tanggal Diterima", formatDate(letter.received_date)],
                    ["Pengirim", letter.sender],
                    ["Penerima", letter.recipient],
                    ["Perihal", letter.subject],
                    ["Klasifikasi", letter.classification],
                    ["Prioritas", letter.priority],
                    ["Status", formatStatus(letter.status)],
                    ["Ringkasan", letter.summary]
                ].map(([label, value]) => `
                    <div class="tu-detail-item">
                        <small>${escapeHTML(label)}</small>
                        <strong>${escapeHTML(value || "-")}</strong>
                    </div>
                `).join("")}

            </div>

            <div style="
                margin-top:25px;
                padding:20px;
                border:1px solid #dceee3;
                border-radius:14px;
                background:#f7fcf8;
            ">

                <h3 style="
                    margin:0 0 15px;
                    color:#087b43;
                ">
                    📎 Lampiran Surat (${attachments.length})
                </h3>

                ${
                    attachments.length
                    ? attachments.map(file => `

                        <div style="
                            display:flex;
                            align-items:center;
                            justify-content:space-between;
                            gap:12px;
                            flex-wrap:wrap;
                            padding:13px;
                            margin-bottom:10px;
                            background:white;
                            border:1px solid #e1eee5;
                            border-radius:10px;
                        ">

                            <div style="min-width:0;flex:1">

                                <strong style="
                                    display:block;
                                    overflow-wrap:anywhere;
                                ">
                                    📄 ${escapeHTML(file.file_name)}
                                </strong>

                                <small style="color:#718078">
                                    ${
                                        (Number(file.file_size) / 1024)
                                        .toFixed(1)
                                    } KB
                                </small>

                            </div>

                            <div style="
                                display:flex;
                                gap:6px;
                                flex-wrap:wrap;
                            ">

                                <button
                                    type="button"
                                    class="tu-action detail"
                                    data-file-action="view"
                                    data-file-id="${escapeHTML(file.id)}">
                                    Lihat
                                </button>

                                <button
                                    type="button"
                                    class="tu-action edit"
                                    data-file-action="download"
                                    data-file-id="${escapeHTML(file.id)}">
                                    Unduh
                                </button>

                                ${
                                    can("tu.letters.delete")
                                    ? `
                                    <button
                                        type="button"
                                        class="tu-action delete"
                                        data-file-action="delete"
                                        data-file-id="${escapeHTML(file.id)}">
                                        Hapus
                                    </button>
                                    `
                                    : ""
                                }

                            </div>

                        </div>

                    `).join("")
                    : `
                        <p style="color:#718078">
                            Belum ada lampiran pada surat ini.
                        </p>
                    `
                }

            </div>

            <div class="tu-form-footer">

                <button
                    class="tu-btn tu-btn-light"
                    id="tuCloseDetail">
                    Tutup
                </button>

            </div>

        `;

        el("tuCloseDetail").onclick = closeModal;

        // Simpan referensi lampiran untuk event handler.
        window.tuCurrentAttachments = attachments;

    } catch (error) {

        console.error("TU detail:", error);

        el("tuModalBody").innerHTML = `
            <p style="color:#dc3545">
                Gagal mengambil detail lampiran:
                ${escapeHTML(error.message)}
            </p>

            <button
                class="tu-btn tu-btn-light"
                id="tuCloseDetail">
                Tutup
            </button>
        `;

        el("tuCloseDetail").onclick = closeModal;
    }
}

    /* =====================================================
       HAPUS SURAT
    ===================================================== */

    async function deleteLetter(id) {

        if (!can("tu.letters.delete")) {
            notify("Anda tidak mempunyai izin menghapus surat.", "error");
            return;
        }

        const letter = letters.find(x => x.id === id);
        if (!letter) return;

        const approved = confirm(
            "Apakah Anda yakin ingin menghapus surat berikut?\n\n" +
            (letter.letter_number || "Tanpa nomor") +
            "\n" + letter.subject +
            "\n\nData yang dihapus tidak dapat dipulihkan."
        );

        if (!approved) return;

        try {

            const { error } = await dbClient
                .from("tu_letters")
                .delete()
                .eq("id", id);

            if (error) throw error;

            notify("Data surat berhasil dihapus.");

            await loadLetters();

        } catch (error) {

            console.error("TU delete:", error);

            notify(
                "Gagal menghapus surat: " + error.message,
                "error"
            );
        }
    }

    /* =====================================================
       MODAL
    ===================================================== */

    function closeModal() {
        const modal = el("tuModal");
        if (modal) modal.style.display = "none";
    }

    /* =====================================================
       EVENT HANDLERS
    ===================================================== */

    function bindEvents() {

        el("tuAddButton").onclick = () => openForm();

        el("tuRefresh").onclick = loadLetters;

        el("tuCloseModal").onclick = closeModal;

       
// EVENT TOMBOL LAMPIRAN

el("tuModalBody").addEventListener("click", async event => {

    const button = event.target.closest("[data-file-action]");

    if (!button) return;

    const action = button.dataset.fileAction;
    const fileId = button.dataset.fileId;

    const attachments =
        window.tuCurrentAttachments || [];

    const attachment = attachments.find(
        file => String(file.id) === String(fileId)
    );

    if (!attachment) {
        notify("Data lampiran tidak ditemukan.", "error");
        return;
    }

    if (action === "view") {
        await openLetterAttachment(attachment, false);
    }

    if (action === "download") {
        await openLetterAttachment(attachment, true);
    }

    if (action === "delete") {
        await deleteLetterAttachment(attachment);
    }

});


        el("tuModal").addEventListener("click", event => {
            if (event.target.id === "tuModal") {
                closeModal();
            }
        });

        el("tuSearch").addEventListener("input", event => {
            searchText = event.target.value;
            currentPage = 1;
            renderTable();
        });

        el("tuStatusFilter").onchange = event => {
            activeStatus = event.target.value;
            currentPage = 1;
            renderTable();
        };

        document.querySelectorAll(".tu-tab").forEach(button => {
            button.onclick = () => {

                activeType = button.dataset.type;
                currentPage = 1;

                document.querySelectorAll(".tu-tab")
                    .forEach(tab =>
                        tab.classList.remove("active")
                    );

                button.classList.add("active");

                renderTable();
            };
        });

        el("tuTableBody").addEventListener("click", event => {

            const button = event.target.closest(
                "button[data-action]"
            );

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (action === "detail") {
                showDetail(id);
            }

            if (action === "edit") {
                const letter = letters.find(x => x.id === id);
                if (letter) openForm(letter);
            }

            if (action === "delete") {
                deleteLetter(id);
            }
        });

        el("tuPrev").onclick = () => {
            if (currentPage > 1) {
                currentPage--;
                renderTable();
            }
        };

        el("tuNext").onclick = () => {
            const totalPages = Math.max(
                1,
                Math.ceil(
                    getFilteredLetters().length / pageSize
                )
            );

            if (currentPage < totalPages) {
                currentPage++;
                renderTable();
            }
        };
    }

    /* =====================================================
       INITIALIZATION
    ===================================================== */

    window.initTUModule = async function(
        client,
        userProfile,
        userPermissions
    ) {

        if (!client) {
            alert("Koneksi Supabase belum tersedia.");
            return;
        }

        dbClient = client;
        profile = userProfile;
        permissions = userPermissions || [];

        if (!can("tu.letters.read")) {
            alert("Anda tidak mempunyai akses membaca surat.");
            return;
        }

        render();

        await loadLetters();
    };

})();
