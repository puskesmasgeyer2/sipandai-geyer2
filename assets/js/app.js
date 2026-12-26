
/* =====================================================
   SIPANDAI - APPLICATION CONTROLLER
   ===================================================== */

let currentProfile = null;
let currentRoles = [];
let currentPermissions = [];

const $ = (id) => document.getElementById(id);

let defaultModulePanelHTML = null;

function hasPermission(permission) {
    return currentPermissions.includes("*") ||
           currentPermissions.includes(permission);
}

function isAdmin() {
    return currentProfile?.legacyRole?.toLowerCase() === "admin";
}

function showMessage(text, type = "success") {
    const el = $("adminMessage");

    if (!el) return;

    el.textContent = text;
    el.className = "message " + type;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}


/* =====================================================
   NAVIGASI HALAMAN SIPANDAI
   DASHBOARD DAN MODUL OPERASIONAL TERPISAH
===================================================== */

function showPage(page) {

    const modulePanel = $("modulePanel");
    const usersPanel = $("usersPanel");

    // Area konten utama yang menampung dashboard dan modul
    const contentArea = modulePanel.parentElement;

    // Reset tampilan: tampilkan kembali seluruh konten utama
    Array.from(contentArea.children).forEach(child => {
        child.classList.remove("hidden");
    });

    // Sembunyikan panel khusus
    modulePanel.classList.add("hidden");
    usersPanel.classList.add("hidden");

    // Reset navigasi aktif
    document.querySelectorAll(".nav-link[data-page]")
        .forEach(button => button.classList.remove("active"));

    const nav = document.querySelector(
        `.nav-link[data-page="${page}"]`
    );

    if (nav) nav.classList.add("active");

    // ================================================
    // DASHBOARD UTAMA
    // ================================================

    if (page === "dashboard") {
        return;
    }

    // ================================================
    // MASTER PENGGUNA
    // ================================================

    if (page === "users" && isAdmin()) {

        Array.from(contentArea.children).forEach(child => {
            if (child !== usersPanel) {
                child.classList.add("hidden");
            }
        });

        usersPanel.classList.remove("hidden");

        loadUsers();
        return;
    }

    // ================================================
    // DAFTAR MODUL
    // ================================================

    const modules = {

        "tata-usaha": {
            title: "Modul Tata Usaha",
            description: "Administrasi dan persuratan.",
            permission: "tu.letters.read"
        },

        "bok": {
            title: "Modul Pengelolaan BOK",
            description: "Pengelolaan kegiatan dan monitoring BOK.",
            permission: "bok.read"
        },

        "bendahara": {
            title: "Modul Bendahara",
            description: "Administrasi dan pengelolaan keuangan.",
            permission: "bendahara.read"
        },

        "blud": {
            title: "Modul BLUD",
            description: "Pengelolaan administrasi BLUD.",
            permission: "blud.read"
        },

        "pelaporan": {
            title: "Modul Pelaporan Program",
            description: "Monitoring dan pelaporan program.",
            permission: "reports.read"
        },

        "monitoring": {
            title: "Monitoring Pimpinan",
            description: "Ringkasan aktivitas seluruh bagian.",
            permission: "dashboard.read"
        }
    };

    const module = modules[page];

    if (!module) return;

    // ================================================
    // CEK HAK AKSES
    // ================================================

    if (!hasPermission(module.permission)) {

        alert("Anda tidak mempunyai hak akses ke modul ini.");

        showPage("dashboard");
        return;
    }

    // ================================================
    // TUTUP SELURUH KONTEN DASHBOARD
    // SISAKAN HANYA PANEL MODUL
    // ================================================

    Array.from(contentArea.children).forEach(child => {

        if (child !== modulePanel) {
            child.classList.add("hidden");
        }

    });

    modulePanel.classList.remove("hidden");

    // Simpan tampilan awal panel modul
    if (!window.__sipandaiDefaultModulePanelHTML) {
        window.__sipandaiDefaultModulePanelHTML =
            modulePanel.innerHTML;
    }

    // ================================================
    // TATA USAHA
    // ================================================

    if (page === "tata-usaha") {

        modulePanel.innerHTML = `
            <div id="tuApp"></div>
        `;

        if (typeof window.initTUModule !== "function") {

            modulePanel.innerHTML = `
                <div class="message error">
                    File modul Tata Usaha belum berhasil dimuat.
                </div>
            `;

            return;
        }

        window.initTUModule(
            db,
            currentProfile,
            currentPermissions
        );

        return;
    }

    // ================================================
    // MODUL LAIN
    // ================================================

    modulePanel.innerHTML =
        window.__sipandaiDefaultModulePanelHTML;

    $("moduleTitle").textContent = module.title;
    $("moduleDescription").textContent = module.description;
}

function renderNavigation() {
    document.querySelectorAll("[data-permission]").forEach(el => {
        const permission = el.dataset.permission;

        el.classList.toggle(
            "hidden",
            !hasPermission(permission)
        );
    });

    $("userManagementNav").classList.toggle(
        "hidden",
        !isAdmin()
    );
}

async function loadUsers() {
    if (!isAdmin()) return;

    const tbody = $("usersTable");
    tbody.innerHTML = `
        <tr><td colspan="6">Mengambil data pengguna...</td></tr>
    `;

    try {
        const { data, error } = await db.rpc(
            "sipandai_admin_list_users"
        );

        if (error) throw error;

        if (!data || data.length === 0) {
            tbody.innerHTML = `
                <tr><td colspan="6">Belum ada pengguna.</td></tr>
            `;
            return;
        }

        tbody.innerHTML = data.map((user, index) => {
            const roles = (user.assigned_roles || [])
                .map(role => escapeHTML(role))
                .join(", ") || "-";

            return `
                <tr>
                    <td>${index + 1}</td>
                    <td title="${escapeHTML(user.user_id)}">
                        ${escapeHTML(user.user_id.slice(0, 8))}...
                    </td>
                    <td>${escapeHTML(user.legacy_role)}</td>
                    <td>${roles}</td>
                    <td>
                        <span class="badge-role">
                            ${user.is_active ? "Aktif" : "Nonaktif"}
                        </span>
                    </td>
                    <td>
                        <button class="btn-small btn-green"
                            data-action="add-role"
                            data-user="${escapeHTML(user.user_id)}">
                            + Role
                        </button>

                        <button class="btn-small btn-red"
                            data-action="toggle-user"
                            data-user="${escapeHTML(user.user_id)}"
                            data-active="${user.is_active}">
                            ${user.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

    } catch (error) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6">${escapeHTML(error.message)}</td>
            </tr>
        `;
    }
}

async function assignRole(userId) {
    const role = prompt(
        "Masukkan kode role:\n\n" +
        "admin_tu\nkasubbag_tu\nkepala_puskesmas\n" +
        "pengelola_bok\nbendahara\npengelola_blud\n" +
        "pj_program\noperator\npetugas"
    );

    if (!role) return;

    try {
        const { data, error } = await db.rpc(
            "sipandai_admin_assign_role",
            {
                p_user_id: userId,
                p_role_code: role.trim().toLowerCase()
            }
        );

        if (error) throw error;

        showMessage(data || "Role berhasil ditambahkan.");
        await loadUsers();

    } catch (error) {
        showMessage(error.message, "error");
    }
}

async function toggleUser(userId, currentStatus) {
    const newStatus = currentStatus === "true";

    const action = newStatus
        ? "menonaktifkan"
        : "mengaktifkan";

    if (!confirm(`Apakah Anda yakin ingin ${action} akun ini?`)) {
        return;
    }

    try {
        const { data, error } = await db.rpc(
            "sipandai_admin_set_user_active",
            {
                p_user_id: userId,
                p_is_active: !newStatus
            }
        );

        if (error) throw error;

        showMessage(data || "Status pengguna diperbarui.");
        await loadUsers();

    } catch (error) {
        showMessage(error.message, "error");
    }
}

async function initializeApp() {
    try {
        const session = await getCurrentSession();

        if (!session) {
            window.location.replace("login.html");
            return;
        }

        currentProfile = await getCurrentUserProfile();

        if (!currentProfile) {
            window.location.replace("login.html");
            return;
        }

        currentRoles = await getCurrentRoles();
        currentPermissions = await getCurrentPermissions();
       // Tampilkan aplikasi hanya setelah autentikasi berhasil
document.getElementById("appRoot").style.visibility = "visible";

        $("userEmail").textContent =
            currentProfile.email || "Pengguna SIPANDAI";

        $("userRole").textContent =
            currentRoles.map(r => r.role_name).join(", ") ||
            currentProfile.legacyRole;

        $("userAvatar").textContent =
            (currentProfile.email || "S").charAt(0).toUpperCase();

        $("permissionCount").textContent =
            currentPermissions.includes("*")
                ? "Semua"
                : currentPermissions.length;

        $("roleCount").textContent = currentRoles.length;

        renderNavigation();
        showPage("dashboard");

    } catch (error) {
        console.error("SIPANDAI initialization:", error);

        alert(
            "Gagal memuat aplikasi: " + error.message
        );

        await db.auth.signOut();
        window.location.replace("login.html");
    }
}

/* NAVIGATION */
document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);

        if (window.innerWidth <= 700) {
            $("sidebar").classList.remove("open");
        }
    });
});

/* MODULE BUTTONS */
document.querySelectorAll("[data-open]").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.open);
    });
});

/* USER MANAGEMENT */
$("usersTable").addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const userId = button.dataset.user;

    if (button.dataset.action === "add-role") {
        assignRole(userId);
    }

    if (button.dataset.action === "toggle-user") {
        toggleUser(userId, button.dataset.active);
    }
});

$("refreshUsers").addEventListener("click", loadUsers);

$("backDashboard").addEventListener("click", () => {
    showPage("dashboard");
});

/* LOGOUT */
$("logoutButton").addEventListener("click", async () => {
    if (!confirm("Apakah Anda yakin ingin keluar?")) return;

    try {
        await logoutUser();
    } catch (error) {
        alert(error.message);
    }
});

/* MOBILE MENU */
$("menuToggle").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
});

/* AUTH STATE */
db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
        window.location.replace("login.html");
    }
});

/* START */
initializeApp();
