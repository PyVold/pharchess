package com.osamaaboelfath.pharaohchess;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpCookie;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Native HTTPS transport. Credentials are never sent to a redirected or arbitrary host. */
class NativeApi {
    static final String ORIGIN = "https://pharchess.com";
    interface Callback {
        void complete(JSONObject data, String error);
    }
    private final SecureStore store;
    private final JSONObject credentials;
    private final ExecutorService executor = Executors.newFixedThreadPool(3);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<HttpCookie> cookies = new ArrayList<>();
    private boolean closed;

    NativeApi(Context context) {
        store = new SecureStore(context);
        credentials = store.read();
        JSONArray saved = credentials.optJSONArray("cookies");
        if (saved != null) {
            for (int i = 0; i < saved.length(); i++) {
                JSONObject item = saved.optJSONObject(i);
                if (item == null || item.optLong("expires") <= System.currentTimeMillis()) continue;
                HttpCookie cookie = new HttpCookie(item.optString("name"), item.optString("value"));
                cookie.setPath(item.optString("path", "/"));
                cookie.setSecure(true);
                cookie.setMaxAge((item.optLong("expires") - System.currentTimeMillis()) / 1000);
                cookies.add(cookie);
            }
        }
    }

    static JSONObject json(Object... entries) {
        JSONObject out = new JSONObject();
        try {
            for (int i = 0; i < entries.length; i += 2) out.put(String.valueOf(entries[i]), entries[i + 1]);
        } catch (Exception exception) { throw new IllegalArgumentException(exception); }
        return out;
    }

    static String matchedRoom(JSONObject data) {
        Object value = data == null ? null : data.opt("room");
        return value instanceof String && ((String) value).matches("[a-f0-9]{12}") ? (String) value : "";
    }

    static String random(int length) {
        byte[] bytes = new byte[length];
        new SecureRandom().nextBytes(bytes);
        return hex(bytes);
    }

    static String digest(String value) throws Exception {
        return hex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
    }

    private static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder();
        for (byte value : bytes) out.append(String.format(java.util.Locale.ROOT, "%02x", value & 255));
        return out.toString();
    }

    synchronized String beginLogin() throws Exception {
        String verifier = random(32), state = random(16);
        credentials.put("verifier", verifier);
        credentials.put("state", state);
        credentials.put("loginStarted", System.currentTimeMillis());
        store.write(credentials);
        return ORIGIN + "/native-login?challenge=" + digest(verifier) + "&state=" + state;
    }

    synchronized String loginVerifier(String state) {
        if (!state.equals(credentials.optString("state")) || System.currentTimeMillis() - credentials.optLong("loginStarted") > 600000) return "";
        return credentials.optString("verifier");
    }

    synchronized void saveSession(String token) throws Exception {
        credentials.put("token", token);
        credentials.remove("verifier");
        credentials.remove("state");
        credentials.remove("loginStarted");
        store.write(credentials);
    }

    synchronized void clearSession() throws Exception {
        credentials.remove("token");
        store.write(credentials);
    }

    void get(String path, Callback callback) { request(path, null, callback); }
    void post(String path, JSONObject body, Callback callback) { request(path, body, callback); }

    private void request(String path, JSONObject body, Callback callback) {
        if (closed) return;
        executor.execute(() -> {
            JSONObject result = null;
            String error = null;
            HttpURLConnection connection = null;
            try {
                if (!path.startsWith("/api/") || path.contains("\\") || path.contains("\r") || path.contains("\n")) throw new IllegalArgumentException("Invalid API path");
                URL url = new URL(ORIGIN + path);
                connection = (HttpURLConnection) url.openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(18000);
                connection.setRequestProperty("Accept", "application/json");
                connection.setRequestProperty("Origin", ORIGIN);
                connection.setRequestProperty("User-Agent", "PharChess-Android/2.0 Native");
                synchronized (this) {
                    String token = credentials.optString("token");
                    if (!token.isEmpty()) connection.setRequestProperty("X-PharChess-Session", token);
                    StringBuilder header = new StringBuilder();
                    for (HttpCookie cookie : cookies) {
                        if (!cookie.hasExpired() && url.getPath().startsWith(cookie.getPath())) {
                            if (header.length() > 0) header.append("; ");
                            header.append(cookie.getName()).append('=').append(cookie.getValue());
                        }
                    }
                    if (header.length() > 0) connection.setRequestProperty("Cookie", header.toString());
                }
                if (body != null) {
                    connection.setRequestMethod("POST");
                    connection.setRequestProperty("Content-Type", "application/json");
                    connection.setDoOutput(true);
                    byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                    connection.setFixedLengthStreamingMode(bytes.length);
                    try (java.io.OutputStream output = connection.getOutputStream()) { output.write(bytes); }
                }
                int status = connection.getResponseCode();
                updateCookies(connection.getHeaderFields());
                InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                if (stream != null) {
                    try (InputStream input = stream) {
                        byte[] buffer = new byte[8192];
                        int count;
                        while ((count = input.read(buffer)) != -1) {
                            if (output.size() + count > 4000000) throw new java.io.IOException("Response too large");
                            output.write(buffer, 0, count);
                        }
                    }
                }
                result = new JSONObject(output.toString("UTF-8"));
                if (status < 200 || status >= 300) error = result.optString("error", "Connection failed (" + status + ")");
            } catch (Exception exception) {
                error = "Connection unavailable. Please try again.";
            } finally { if (connection != null) connection.disconnect(); }
            JSONObject data = result;
            String message = error;
            main.post(() -> { if (!closed) callback.complete(data, message); });
        });
    }

    private synchronized void updateCookies(Map<String, List<String>> headers) throws Exception {
        boolean changed = false;
        for (Map.Entry<String, List<String>> header : headers.entrySet()) {
            if (!"Set-Cookie".equalsIgnoreCase(header.getKey())) continue;
            for (String line : header.getValue()) {
                for (HttpCookie cookie : HttpCookie.parse(line)) {
                    String domain = cookie.getDomain();
                    if (domain != null && !domain.equals("pharchess.com") && !domain.equals(".pharchess.com")) continue;
                    if (cookie.getPath() == null) cookie.setPath("/");
                    Iterator<HttpCookie> iterator = cookies.iterator();
                    while (iterator.hasNext()) {
                        HttpCookie previous = iterator.next();
                        if (previous.getName().equals(cookie.getName()) && previous.getPath().equals(cookie.getPath())) iterator.remove();
                    }
                    if (cookie.getMaxAge() != 0) cookies.add(cookie);
                    changed = true;
                }
            }
        }
        if (!changed) return;
        JSONArray saved = new JSONArray();
        for (HttpCookie cookie : cookies) {
            if (cookie.hasExpired()) continue;
            long seconds = cookie.getMaxAge() < 0 ? 86400 : cookie.getMaxAge();
            saved.put(json("name", cookie.getName(), "value", cookie.getValue(), "path", cookie.getPath(), "expires", System.currentTimeMillis() + seconds * 1000));
        }
        credentials.put("cookies", saved);
        store.write(credentials);
    }

    void close() { closed = true; executor.shutdownNow(); }
}
