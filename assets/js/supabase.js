
/* =================================================
   SIPANDAI - SUPABASE CLIENT
   ================================================= */

if (
    !SUPABASE_CONFIG.url ||
    !SUPABASE_CONFIG.anonKey ||
    SUPABASE_CONFIG.url.includes("MASUKKAN_")
) {
    throw new Error("Konfigurasi Supabase belum diisi.");
}

const db = window.supabase.createClient(
    SUPABASE_CONFIG.url,
    SUPABASE_CONFIG.anonKey,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);
