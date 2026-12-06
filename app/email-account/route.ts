import {cookies} from 'next/headers';
import {AUTH_ORIGIN, authClient, safeAuthReturn} from '../../lib/supabase-auth';

export const dynamic = 'force-dynamic';

const messages = {
 en: {
  login: 'Sign in with email', signup: 'Create an account', email: 'Email address', password: 'Password',
  haveAccount: 'Already have an account? Sign in', back: 'Back to PharChess',
  checkEmail: 'Check your inbox for a confirmation link, then return here to sign in.',
  invalid: 'Enter a valid email address and password.', weak: 'Choose a password with at least 8 characters.',
  failed: 'Could not sign in with those details.', unconfirmed: 'Confirm your email address before signing in.',
  unavailable: 'Email sign-in is temporarily unavailable. Try again later.', delayed: 'Too many attempts. Try again later.',
 },
 ar: {
  login: 'الدخول بالإيميل', signup: 'اعمل حساب', email: 'الإيميل', password: 'الباسورد',
  haveAccount: 'عندك حساب؟ سجّل الدخول', back: 'ارجع لـ PharChess',
  checkEmail: 'افتح إيميلك واضغط على رابط التأكيد، وبعدها ارجع هنا وسجّل الدخول.',
  invalid: 'اكتب إيميل وباسورد صحيحين.', weak: 'اختار باسورد من ٨ حروف أو أكتر.',
  failed: 'تعذر تسجيل الدخول بالبيانات دي.', unconfirmed: 'أكد إيميلك قبل ما تسجّل الدخول.',
  unavailable: 'الدخول بالإيميل مش متاح دلوقتي. جرّب تاني بعد شوية.', delayed: 'محاولات كتير. جرّب تاني بعد شوية.',
 },
 fr: {
  login: 'Se connecter par e-mail', signup: 'Créer un compte', email: 'Adresse e-mail', password: 'Mot de passe',
  haveAccount: 'Vous avez déjà un compte ? Connectez-vous', back: 'Retour à PharChess',
  checkEmail: 'Ouvrez le lien de confirmation dans votre boîte mail, puis revenez ici pour vous connecter.',
  invalid: 'Saisissez une adresse e-mail et un mot de passe valides.', weak: 'Choisissez un mot de passe d’au moins 8 caractères.',
  failed: 'Impossible de se connecter avec ces identifiants.', unconfirmed: 'Confirmez votre adresse e-mail avant de vous connecter.',
  unavailable: 'La connexion par e-mail est temporairement indisponible.', delayed: 'Trop de tentatives. Réessayez plus tard.',
 },
} as const;

type Message = keyof typeof messages.en;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({
 '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]!));
const headers = {
 'Cache-Control': 'private, no-store',
 'Referrer-Policy': 'same-origin',
 'X-Content-Type-Options': 'nosniff',
 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

function formState(url: URL) {
 const requestedLanguage = url.searchParams.get('lang');
 const lang: keyof typeof messages = requestedLanguage === 'ar' || requestedLanguage === 'fr' ? requestedLanguage : 'en';
 return {
  lang,
  signup: url.searchParams.get('mode') === 'signup',
  returnTo: safeAuthReturn(url.searchParams.get('return_to')),
 };
}

function formPage(state: ReturnType<typeof formState>, status = 200, message?: Message) {
 const {lang, signup, returnTo} = state;
 const t = messages[lang];
 const formUrl = (register: boolean) => '/email-account?' + new URLSearchParams({
  lang, return_to: returnTo, mode: register ? 'signup' : 'login',
 });
 const title = signup ? t.signup : t.login;
 const notice = message ? `<p role="${status >= 400 ? 'alert' : 'status'}">${t[message]}</p>` : '';
 return new Response(`<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · PharChess</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:24px;background:#081f2b;color:#f2e9d2;font:1rem/1.5 system-ui}
main{width:min(100%,28rem);margin:8vh auto;padding:24px;border:1px solid #897445;border-radius:20px}
h1{font-size:1.55rem;color:#dfbc76;margin:8px 0 20px}label,input,button{display:block;width:100%}
input{margin:6px 0 16px;padding:12px;border:1px solid #897445;border-radius:8px;background:#102e3c;color:inherit;font:inherit}
button{border:0;border-radius:8px;padding:12px;background:#dfbc76;color:#081f2b;font:inherit;font-weight:600;cursor:pointer}
a{color:#f3d695}a,button,input{outline-offset:3px}[role=alert]{color:#ffb6ab}p{overflow-wrap:anywhere}
</style>
<main><div>PharChess</div><h1>${title}</h1>${notice}
<form method="post" action="${escapeHtml(formUrl(signup))}">
<label for="email">${t.email}</label>
<input id="email" name="email" type="email" maxlength="254" autocomplete="username" autocapitalize="none" required>
<label for="password">${t.password}</label>
<input id="password" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" ${signup ? 'minlength="8"' : ''} maxlength="256" required>
<button>${title}</button></form>
<p><a href="${escapeHtml(formUrl(!signup))}">${signup ? t.haveAccount : t.signup}</a></p>
<a href="${escapeHtml(returnTo)}">${t.back}</a></main></html>`,
 {status, headers: {...headers, 'Content-Type': 'text/html; charset=utf-8'}});
}

function redirect(path: string) {
 return new Response(null, {status: 303, headers: {...headers, Location: AUTH_ORIGIN + path}});
}

export function GET(request: Request) {
 const url = new URL(request.url);
 if (url.origin !== AUTH_ORIGIN) return redirect('/email-account' + url.search);
 return formPage(formState(url));
}

export async function POST(request: Request) {
 const url = new URL(request.url);
 const state = formState(url);
 if (url.origin !== AUTH_ORIGIN || request.headers.get('Origin') !== AUTH_ORIGIN) {
  return new Response(null, {status: 403, headers});
 }
 if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) {
  return new Response(null, {status: 415, headers});
 }
 const raw = await request.text();
 if (raw.length > 4096) return new Response(null, {status: 413, headers});
 const form = new URLSearchParams(raw);
 const email = form.get('email')?.trim() ?? '';
 const password = form.get('password') ?? '';
 if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254 || !password || password.length > 256) {
  return formPage(state, 400, 'invalid');
 }
 if (state.signup && password.length < 8) return formPage(state, 400, 'weak');

 try {
  const client = await authClient();
  if (!client) return formPage(state, 503, 'unavailable');
  if (state.signup) {
   const {data, error} = await client.auth.signUp({
    email, password, options: {emailRedirectTo: AUTH_ORIGIN + '/api/auth/callback'},
   });
   if (error?.code === 'user_already_exists') return formPage({...state, signup: false}, 200, 'checkEmail');
   if (error?.status === 429) return formPage(state, 429, 'delayed');
   if (error?.code === 'weak_password') return formPage(state, 400, 'weak');
   if (error) return formPage(state, 503, 'unavailable');
   if (data.session && data.user?.email_confirmed_at) return redirect(state.returnTo);
   (await cookies()).set('pharaoh-auth-return', state.returnTo, {
    secure: true, httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600,
   });
   return formPage({...state, signup: false}, 200, 'checkEmail');
  }

  const {data, error} = await client.auth.signInWithPassword({email, password});
  if (error?.status === 429) return formPage(state, 429, 'delayed');
  if (error?.code === 'email_not_confirmed') return formPage(state, 400, 'unconfirmed');
  if (error && (!error.status || error.status >= 500)) return formPage(state, 503, 'unavailable');
  if (error || !data.session || !data.user?.email_confirmed_at) return formPage(state, 401, 'failed');
  return redirect(state.returnTo);
 } catch {
  return formPage(state, 503, 'unavailable');
 }
}
