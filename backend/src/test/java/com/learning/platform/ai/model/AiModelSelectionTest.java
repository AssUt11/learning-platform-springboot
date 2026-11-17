package com.learning.platform.ai.model;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.*;
import com.learning.platform.ai.config.AiProperties;
import com.learning.platform.exception.BusinessException;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;

class AiModelSelectionTest {
    private static class Directory extends AiModelCatalog {
        final AtomicInteger launches = new AtomicInteger();
        Directory(AiProperties props, boolean enabled) { super(props, new ObjectMapper(), enabled); }
        protected JsonNode get(String url, String key) { return new ObjectMapper().createObjectNode(); }
        protected boolean llamaInstalled() { return true; }
        protected boolean ollamaInstalled() { return true; }
        protected boolean startupSupported() { return true; }
        protected Map<String, String> installedOllamaModels(JsonNode tags) { return Map.of(ollamaId("qwen3:8b-q4_K_M"), "qwen3:8b-q4_K_M"); }
        protected void launch(String provider, Path script) { launches.incrementAndGet(); }
    }
    private AiProperties properties() { AiProperties p = new AiProperties(); p.setEnabled(true); p.setProvider("llamafactory"); return p; }
    private MockHttpServletRequest local() { var request = new MockHttpServletRequest(); request.setRemoteAddr("127.0.0.1"); request.setServerName("127.0.0.1"); request.addHeader("Origin", "http://127.0.0.1:5173"); return request; }

    @Test void selectionsAreIsolatedAndRestoredAfterExceptions() throws Exception {
        assertEquals("default", AiModelContext.current());
        AiModelContext.withModel("llamafactory", () -> {
            assertEquals("llamafactory", AiModelContext.current());
            assertThrows(IllegalStateException.class, () -> AiModelContext.withModel("ollama-safe", () -> { throw new IllegalStateException("failed"); }));
            assertEquals("llamafactory", AiModelContext.current()); return null;
        });
        assertEquals("default", AiModelContext.current());
    }
    @Test void jobsKeepTheirChosenModelAndDoNotLeakIntoTheNextJob() throws Exception {
        var pool = Executors.newSingleThreadExecutor();
        try {
            var selected = new CompletableFuture<String>();
            Runnable captured = AiModelContext.withModel("model-A", () -> AiModelContext.wrap(() -> selected.complete(AiModelContext.current())));
            AiModelContext.withModel("model-B", () -> { pool.submit(captured).get(2, TimeUnit.SECONDS); return null; });
            assertEquals("model-A", selected.get(2, TimeUnit.SECONDS));
            assertEquals("default", pool.submit(AiModelContext::current).get(2, TimeUnit.SECONDS));
        } finally { pool.shutdownNow(); }
    }
    @Test void providerSelectionDoesNotMutateGlobalModelConfiguration() throws Exception {
        AiProperties properties = properties(); String original = properties.getOllama().getModel();
        try (var ignored = new CloseDirectory(new Directory(properties, false))) {
            var catalog = ignored.directory;
            var routing = new RoutingAiModelProvider(catalog);
            String id = AiModelCatalog.ollamaId("qwen3:8b-q4_K_M");
            AiModelContext.withModel(id, () -> {
                assertEquals("ollama", routing.providerCode()); assertEquals("qwen3:8b-q4_K_M", routing.modelCode()); assertEquals(id, routing.selectedModelId()); return null;
            });
            assertEquals("llamafactory", routing.providerCode());
            assertEquals("llamafactory", properties.getProvider()); assertEquals(original, properties.getOllama().getModel());
            assertThrows(BusinessException.class, () -> catalog.provider("unknown-model"));
        }
    }
    @Test void malformedHeadersAreRejectedAndRequestScopeIsAlwaysCleared() throws Exception {
        var filter = new AiModelRequestFilter(); var request = local(); var response = new MockHttpServletResponse();
        request.addHeader("X-AI-Model", "llamafactory");
        filter.doFilter(request, response, (req, res) -> assertEquals("llamafactory", AiModelContext.current()));
        assertEquals("default", AiModelContext.current());
        var invalid = local(); invalid.addHeader("X-AI-Model", "../../a;run"); var rejected = new MockHttpServletResponse();
        filter.doFilter(invalid, rejected, (req, res) -> fail("Invalid model reached the application"));
        assertEquals(400, rejected.getStatus()); assertEquals("default", AiModelContext.current());
    }
    @Test void localProxyChainMustBeEntirelyLocal() {
        assertTrue(LocalModelAccess.allowed(local()));
        var remote = local(); remote.setRemoteAddr("192.0.2.10"); assertFalse(LocalModelAccess.allowed(remote));
        var forged = local(); forged.addHeader("X-Forwarded-For", "127.0.0.1, 192.0.2.11"); assertFalse(LocalModelAccess.allowed(forged));
        var origin = local(); origin.removeHeader("Origin"); origin.addHeader("Origin", "https://example.org"); assertFalse(LocalModelAccess.allowed(origin));
        var forwarded = local(); forwarded.addHeader("Forwarded", "for=127.0.0.1"); assertFalse(LocalModelAccess.allowed(forwarded));
        var host = local(); host.addHeader("X-Forwarded-Host", "example.org"); assertFalse(LocalModelAccess.allowed(host));
    }
    @Test void startupIsExplicitlyEnabledAndNeverExposedToRemoteRequests() {
        try (var closed = new CloseDirectory(new Directory(properties(), false)); var open = new CloseDirectory(new Directory(properties(), true))) {
            assertFalse(Boolean.TRUE.equals(closed.directory.list(local()).get("startupEnabled")));
            assertEquals(403, assertThrows(BusinessException.class, () -> closed.directory.start(local(), "llamafactory")).getCode());
            var remote = local(); remote.setRemoteAddr("192.0.2.13");
            assertFalse(Boolean.TRUE.equals(open.directory.list(remote).get("startupEnabled")));
            assertEquals(403, assertThrows(BusinessException.class, () -> open.directory.start(remote, "llamafactory")).getCode());
            assertEquals(0, open.directory.launches.get());
        }
    }
    @Test void startupIsIdempotentAndOnlyAcceptsInstalledModelIds() throws Exception {
        try (var close = new CloseDirectory(new Directory(properties(), true))) {
            var catalog = close.directory;
            assertEquals(404, assertThrows(BusinessException.class, () -> catalog.start(local(), "not-installed")).getCode());
            assertEquals("starting", catalog.start(local(), "llamafactory").get("status"));
            assertEquals("starting", catalog.start(local(), "llamafactory").get("status"));
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
            while (catalog.launches.get() == 0 && System.nanoTime() < deadline) Thread.sleep(5);
            assertEquals(1, catalog.launches.get());
        }
    }
    @Test void nonstandardOrRemoteConfiguredPortsAreNotLaunchedByFixedLocalScripts() {
        var props = properties(); props.getLlamaFactory().setBaseUrl("http://127.0.0.1:8765/v1");
        try (var close = new CloseDirectory(new Directory(props, true))) {
            assertEquals(403, assertThrows(BusinessException.class, () -> close.directory.start(local(), "llamafactory")).getCode());
            assertEquals(0, close.directory.launches.get());
        }
    }
    private record CloseDirectory(Directory directory) implements AutoCloseable { public void close() { directory.close(); } }
}
