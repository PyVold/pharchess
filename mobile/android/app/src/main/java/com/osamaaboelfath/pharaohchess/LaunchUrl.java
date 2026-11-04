package com.osamaaboelfath.pharaohchess;

import java.net.URI;
import java.net.URISyntaxException;

/** Incoming invitations may only launch our canonical HTTPS origin. */
public final class LaunchUrl {
    public static final String HOME = "https://pharchess.com/?source=android";
    private LaunchUrl() {}
    public static String resolve(String value) {
        if (value == null) return HOME;
        try {
            URI uri = new URI(value);
            String scheme = uri.getScheme(), host = uri.getHost();
            if (uri.getUserInfo() != null) return HOME;
            if ("pharaohchess".equalsIgnoreCase(scheme) && "room".equalsIgnoreCase(host)
                    && uri.getPort() == -1 && uri.getPath() != null
                    && uri.getPath().matches("/[a-fA-F0-9]{12}")) {
                return "https://pharchess.com/?room=" + uri.getPath().substring(1).toLowerCase(java.util.Locale.ROOT) + "&join=1&source=android";
            }
            if (!"https".equalsIgnoreCase(scheme) || (uri.getPort() != -1 && uri.getPort() != 443)
                    || !("pharchess.com".equalsIgnoreCase(host)
                    || "pharaoh-chess.osama-aboelfath.chatgpt.site".equalsIgnoreCase(host))) return HOME;
            String path = uri.getRawPath();
            return "https://pharchess.com" + (path == null || path.isEmpty() ? "/" : path)
                    + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery())
                    + (uri.getRawFragment() == null ? "" : "#" + uri.getRawFragment());
        } catch (URISyntaxException exception) { return HOME; }
    }
}
