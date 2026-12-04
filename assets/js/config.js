// ===== Sirf ye file badalni hai =====
// SUPABASE_ANON_KEY "public" key hai — RLS ki wajah se frontend me rakhna safe hai.
// SERVICE_ROLE key yahan KABHI mat daalna (wo sirf Edge Function secrets me rehti hai).
window.CONFIG = {
  SUPABASE_URL: "https://zecjaemlvsqtzoafvpge.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_dGLnV1UxULskOGigDt84wA_Wfbv_zzuY",
  PRODUCT: "OCS School ERP",
  SUPPORT_PHONE: "916367455008",     // WhatsApp floating button (country code ke saath)
  SUPPORT_EMAIL: "info@jaifindia.org",
  SITE_URL: "https://erp.jaifindia.org/",    // website ka address (app me public page / login link ke liye)
};
