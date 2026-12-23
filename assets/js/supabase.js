
/* SIPANDAI - SUPABASE CLIENT */

(function () {
    if (!window.supabase) {
        throw new Error("Library Supabase gagal dimuat.");
    }

    const url = SUPABASE_CONFIG.url.trim();
    const key = SUPABASE_CONFIG.anonKey.trim();

    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
        throw new Error("Project URL Supabase tidak valid.");
    }

    if (!key || key.includes("ISI_DENGAN")) {
        throw new Error("Publishable key belum diisi.");
    }

    window.db = window.supabase.createClient(
        url,
        key,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );
})();
