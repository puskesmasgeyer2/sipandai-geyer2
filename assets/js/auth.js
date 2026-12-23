
/* =================================================
   SIPANDAI - AUTHENTICATION
   ================================================= */

async function getCurrentSession() {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    return data.session;
}

async function getCurrentUserProfile() {
    const session = await getCurrentSession();

    if (!session) return null;

    const user = session.user;

    const { data, error } = await db
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", user.id)
        .single();

    if (error) throw error;

    if (!data || data.is_active !== true) {
        await db.auth.signOut();
        throw new Error(
            "Akun Anda tidak aktif. Hubungi administrator."
        );
    }

    return {
        id: user.id,
        email: user.email || "",
        legacyRole: data.role,
        isActive: data.is_active
    };
}

async function getCurrentRoles() {
    const { data, error } = await db
        .from("sipandai_user_roles")
        .select(`
            role_id,
            sipandai_roles (
                role_code,
                role_name
            )
        `)
        .order("assigned_at", { ascending: true });

    if (error) throw error;

    return (data || [])
        .map(item => item.sipandai_roles)
        .filter(Boolean);
}

async function getCurrentPermissions() {
    const { data, error } = await db
        .from("sipandai_user_roles")
        .select(`
            sipandai_roles (
                sipandai_role_permissions (
                    sipandai_permissions (
                        permission_code
                    )
                )
            )
        `);

    if (error) throw error;

    const permissions = new Set();

    (data || []).forEach(item => {
        const role = item.sipandai_roles;
        if (!role) return;

        (role.sipandai_role_permissions || []).forEach(rp => {
            const permission = rp.sipandai_permissions;

            if (permission?.permission_code) {
                permissions.add(permission.permission_code);
            }
        });
    });

    const profile = await getCurrentUserProfile();

    if (profile?.legacyRole?.toLowerCase() === "admin") {
        permissions.add("*");
    }

    return [...permissions];
}

async function loginUser(email, password) {
    const { data, error } = await db.auth.signInWithPassword({
        email,
        password
    });

    if (error) throw error;

    try {
        const profile = await getCurrentUserProfile();

        if (!profile) {
            throw new Error("Profil pengguna tidak ditemukan.");
        }

        return data;
    } catch (err) {
        await db.auth.signOut();
        throw err;
    }
}

async function logoutUser() {
    const { error } = await db.auth.signOut();

    if (error) throw error;

    window.location.replace("login.html");
}
