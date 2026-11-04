declare namespace Cloudflare {
  interface Env {
    SUPABASE_URL?: string;
    SUPABASE_PUBLISHABLE_KEY?: string;
    RESEND_API_KEY?: string;
    EMAIL_FROM?: string;
    EMAIL_REPLY_TO?: string;
    RESEND_WEBHOOK_SECRET?: string;
    DB?: D1Database;
    SITE_ADMIN_EMAIL?: string;
    WEB_PUSH_PRIVATE_KEY?: string;
    WEB_PUSH_PUBLIC_KEY?: string;
    BUCKET?: R2Bucket;
  }
}
