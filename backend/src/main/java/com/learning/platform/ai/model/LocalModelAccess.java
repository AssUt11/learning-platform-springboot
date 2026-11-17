package com.learning.platform.ai.model;

import java.net.URI;
import java.util.*;
import javax.servlet.http.HttpServletRequest;

final class LocalModelAccess {
    private LocalModelAccess() {}
    static boolean allowed(HttpServletRequest request) {
        if (!loopback(request.getRemoteAddr()) || !loopback(request.getServerName())) return false;
        if (request.getHeader("Forwarded") != null) return false;
        for (String header : List.of("X-Forwarded-For", "X-Real-IP")) {
            String value = request.getHeader(header);
            if (value != null && Arrays.stream(value.split(",", -1)).anyMatch(h -> !loopback(h.trim()))) return false;
        }
        String host = request.getHeader("X-Forwarded-Host");
        if (host != null && Arrays.stream(host.split(",", -1)).anyMatch(h -> !localUrl("http://" + h.trim()))) return false;
        String origin = request.getHeader("Origin");
        return origin == null || localUrl(origin);
    }
    static boolean localUrl(String url) {
        try {
            URI uri = URI.create(url);
            return Set.of("http", "https").contains(uri.getScheme()) && uri.getUserInfo() == null
                && loopback(uri.getHost()) && (uri.getPath() == null || uri.getPath().isEmpty() || uri.getPath().equals("/"));
        } catch (RuntimeException invalid) { return false; }
    }
    static boolean localService(String url) {
        try { URI uri = URI.create(url); return Set.of("http", "https").contains(uri.getScheme()) && uri.getUserInfo() == null && loopback(uri.getHost()); }
        catch (RuntimeException invalid) { return false; }
    }
    private static boolean loopback(String value) {
        if (value == null) return false;
        String host = value.toLowerCase(Locale.ROOT).replace("[", "").replace("]", "");
        return Set.of("localhost", "127.0.0.1", "::1", "0:0:0:0:0:0:0:1", "::ffff:127.0.0.1").contains(host);
    }
}
