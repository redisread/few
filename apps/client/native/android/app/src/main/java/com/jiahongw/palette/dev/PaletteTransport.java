package com.jiahongw.palette.dev;

import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;
import org.json.JSONTokener;

final class PaletteTransport {
    static final int MAX_BYTES = 8 * 1024 * 1024;
    private static final String ORIGIN = BuildConfig.PALETTE_API_ORIGIN;
    private static final String TARGET = BuildConfig.PALETTE_API_TARGET;
    private static final String COOKIE = "better-auth.session_token";
    private static final String UUID = "[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}";
    private final SecureSession session;

    PaletteTransport(SecureSession session) {
        validateConfiguration();
        this.session = session;
    }

    private static void validateConfiguration() {
        URI origin = URI.create(ORIGIN);
        URI target = URI.create(TARGET);
        boolean local = ORIGIN.equals("http://localhost:5191") && TARGET.equals("http://10.0.2.2:5191");
        boolean production = ORIGIN.equals("https://palette.jiahongw.com") && TARGET.equals(ORIGIN);
        if ((!local && !production) || origin.getHost() == null || target.getHost() == null
            || !origin.getScheme().equals(target.getScheme())) {
            throw new IllegalStateException("应用连接配置无效");
        }
    }

    // Called on a single worker so revocation and cookie updates stay ordered with requests.
    Map<String, Object> send(Map<?, ?> fields) throws Exception {
        Object rawPath = fields.get("path");
        Object rawMethod = fields.get("method");
        if (!(rawPath instanceof String path) || !(rawMethod instanceof String method)
            || !path.startsWith("/api/") || path.contains("\\")) {
            throw new IllegalArgumentException("请求路径无效");
        }
        // The route allowlist checks path segments. Search terms stay in the query.
        URI route = URI.create(path);
        if (route.getHost() != null || route.getRawFragment() != null || !allowed(method, route.getRawPath())) {
            throw new IllegalArgumentException("请求路径无效");
        }
        String endpoint = route.getRawPath();
        boolean signIn = endpoint.equals("/api/auth/sign-in/email");
        boolean sessionlessAuth = endpoint.equals("/api/auth/sign-up/email")
            || endpoint.equals("/api/auth/send-verification-email")
            || endpoint.equals("/api/auth/request-password-reset");
        boolean signOut = endpoint.equals("/api/auth/sign-out");
        int timeout = method.equals("PUT") ? 60_000 : 15_000;

        URI target = URI.create(TARGET + path);
        if (!target.isAbsolute() || !target.getScheme().equals(URI.create(ORIGIN).getScheme())) {
            throw new IllegalStateException("连接地址无效");
        }
        HttpURLConnection connection = (HttpURLConnection) target.toURL().openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod(method);
            connection.setUseCaches(false);
            connection.setConnectTimeout(timeout);
            connection.setReadTimeout(timeout);
            connection.setRequestProperty("Cache-Control", "no-cache, no-store");
            if (fields.get("expectedOwner") instanceof String owner) {
                if (!owner.matches("[a-zA-Z0-9_-]{1,128}")) throw new IllegalArgumentException("账号格式无效");
                connection.setRequestProperty("X-Palette-Expected-Owner", owner);
            }
            String cookie = signIn || sessionlessAuth ? null : session.read();
            if (cookie != null) connection.setRequestProperty("Cookie", cookie);
            if (!method.equals("GET")) writeBody(connection, method, fields);

            int status = connection.getResponseCode();
            if ((status >= 300 && status < 400)
                || (connection.getHeaderField("Location") != null && (status < 200 || status >= 300))) {
                throw new IllegalStateException("拒绝跳转");
            }
            byte[] bytes;
            try (InputStream body = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
                bytes = readBounded(body, MAX_BYTES);
            }

            if (status >= 200 && status < 300) {
                if (signIn) {
                    session.write(readSessionCookie(connection.getHeaderFields(), ORIGIN.startsWith("https://")));
                    bytes = new byte[0];
                } else if (signOut) {
                    session.remove();
                    bytes = new byte[0];
                } else if (sessionlessAuth || endpoint.equals("/api/auth/update-user")) {
                    bytes = new byte[0];
                } else if (endpoint.equals("/api/auth/get-session")) {
                    Object decoded = new JSONTokener(new String(bytes, StandardCharsets.UTF_8)).nextValue();
                    if (decoded instanceof JSONObject document) {
                        JSONObject user = document.getJSONObject("user");
                        bytes = new JSONObject().put("user", new JSONObject()
                            .put("id", user.getString("id"))
                            .put("emailVerified", user.getBoolean("emailVerified")))
                            .toString().getBytes(StandardCharsets.UTF_8);
                    } else if (decoded != JSONObject.NULL) {
                        throw new IllegalStateException("会话格式无效");
                    }
                }
            }
            String type = connection.getContentType();
            var response = new HashMap<String, Object>();
            response.put("status", status);
            response.put("type", type == null ? "application/octet-stream" : type);
            response.put("data", Base64.encodeToString(bytes, Base64.NO_WRAP));
            return response;
        } finally {
            connection.disconnect();
        }
    }

    private static boolean allowed(String method, String path) {
        if (path == null) return false;
        return switch (method) {
            case "GET" -> path.equals("/api/auth/get-session") || path.equals("/api/items")
                || path.equals("/api/me") || path.equals("/api/stats") || path.equals("/api/scenes")
                || path.matches("/api/items/" + UUID) || path.matches("/api/assets/" + UUID + "/content")
                || path.equals("/api/outfits") || path.matches("/api/outfits/" + UUID)
                || path.equals("/api/clearances") || path.equals("/api/trash/batches")
                || path.matches("/api/items/" + UUID + "/(impact|type-change)")
                || path.matches("/api/trash/(item|outfit|batch)/" + UUID + "/preview");
            case "POST" -> Arrays.asList("/api/auth/sign-in/email", "/api/auth/sign-out", "/api/auth/update-user",
                "/api/auth/sign-up/email", "/api/auth/send-verification-email", "/api/auth/request-password-reset",
                "/api/bootstrap", "/api/items",
                "/api/assets", "/api/outfits", "/api/scenes").contains(path)
                || path.matches("/api/outfits/" + UUID + "/(favorite|copy|delete)")
                || path.matches("/api/items/" + UUID + "/(clearance(/restore)?|delete)")
                || path.matches("/api/trash/(item|outfit|batch)/" + UUID + "/restore");
            case "PATCH" -> path.matches("/api/(outfits|items)/" + UUID);
            case "PUT" -> path.matches("/api/assets/" + UUID + "/content");
            default -> false;
        };
    }

    private static void writeBody(HttpURLConnection connection, String method, Map<?, ?> fields) throws Exception {
        boolean image = method.equals("PUT");
        String type = image ? "image/jpeg" : "application/json";
        if (!type.equals(fields.get("contentType")) || !(fields.get("body") instanceof String input)
            || input.length() > (image ? (MAX_BYTES + 2) / 3 * 4 : 32 * 1024)) {
            throw new IllegalArgumentException("请求内容无效");
        }
        byte[] content = image ? Base64.decode(input, Base64.NO_WRAP) : input.getBytes(StandardCharsets.UTF_8);
        if (content.length > (image ? MAX_BYTES : 32 * 1024)) {
            throw new IllegalArgumentException("请求内容过大");
        }
        connection.setRequestProperty("Content-Type", type);
        connection.setRequestProperty("Origin", ORIGIN);
        connection.setDoOutput(true);
        connection.setFixedLengthStreamingMode(content.length);
        try (var output = connection.getOutputStream()) {
            output.write(content);
        }
    }

    static boolean acceptsSessionCookieName(String name, boolean httpOnly, boolean secureOrigin) {
        if (!httpOnly) return false;
        return COOKIE.equals(name) || (secureOrigin && ("__Secure-" + COOKIE).equals(name));
    }

    private static String readSessionCookie(Map<String, List<String>> headers, boolean secureOrigin) {
        for (var entry : headers.entrySet()) {
            if (!"set-cookie".equalsIgnoreCase(entry.getKey())) continue;
            for (String header : entry.getValue()) {
                String[] parts = header.split(";");
                String pair = parts[0].trim();
                int separator = pair.indexOf('=');
                if (separator <= 0) continue;
                String name = pair.substring(0, separator);
                if (!acceptsSessionCookieName(name, true, secureOrigin)) continue;
                boolean httpOnly = false;
                for (int index = 1; index < parts.length; index++) {
                    if ("HttpOnly".equalsIgnoreCase(parts[index].trim())) {
                        httpOnly = true;
                        break;
                    }
                }
                if (acceptsSessionCookieName(name, httpOnly, secureOrigin)
                    && pair.length() > separator + 1) return pair;
            }
        }
        throw new IllegalStateException("登录响应缺少安全会话");
    }

    static byte[] readBounded(InputStream stream, int limit) throws Exception {
        var output = new ByteArrayOutputStream();
        if (stream == null) return output.toByteArray();
        byte[] buffer = new byte[16_384];
        for (int length; (length = stream.read(buffer)) != -1; ) {
            if (output.size() + length > limit) throw new IllegalStateException("响应过大");
            output.write(buffer, 0, length);
        }
        return output.toByteArray();
    }
}
