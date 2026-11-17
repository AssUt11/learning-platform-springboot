package com.learning.platform.ai.model;

import com.fasterxml.jackson.databind.*;
import com.learning.platform.ai.config.AiProperties;
import com.learning.platform.ai.domain.AiModelProvider;
import com.learning.platform.ai.provider.llamafactory.LlamaFactoryProvider;
import com.learning.platform.ai.provider.ollama.OllamaProvider;
import com.learning.platform.exception.BusinessException;
import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import javax.annotation.PreDestroy;
import javax.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AiModelCatalog {
    private final AiProperties properties;
    private final ObjectMapper mapper;
    private final boolean localStartEnabled;
    private final Path root;
    @Value("${app.ai.models.ollama-models-dir:}") private String modelsDirectory = "";
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(700)).build();
    private final Map<String, AiModelProvider> providers = new ConcurrentHashMap<>();
    private final Map<String, Long> starting = new ConcurrentHashMap<>();
    private final Map<String, String> startErrors = new ConcurrentHashMap<>();
    private final ExecutorService launcher = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "ai-model-launcher"); t.setDaemon(true); return t; });

    public AiModelCatalog(AiProperties properties, ObjectMapper mapper,
        @Value("${app.ai.models.local-start-enabled:false}") boolean localStartEnabled) {
        this.properties = properties; this.mapper = mapper; this.localStartEnabled = localStartEnabled;
        Path cwd = Path.of("").toAbsolutePath().normalize();
        this.root = Files.isRegularFile(cwd.resolve("scripts/start-ai-model.ps1")) ? cwd : cwd.getParent() == null ? cwd : cwd.getParent();
    }

    public Map<String, Object> list(HttpServletRequest request) {
        boolean allowStart = localStartEnabled && LocalModelAccess.allowed(request) && properties.isEnabled() && startupSupported();
        List<Map<String, Object>> models = discover(allowStart);
        String configured = configuredId();
        return Map.of("models", models, "defaultId", configured, "startupEnabled", allowStart,
            "enabled", properties.isEnabled(), "message", properties.isEnabled() ? "" : "AI 功能未启用，请使用项目的 AI 启动配置。");
    }

    private String configuredId() {
        return "llamafactory".equals(properties.getProvider()) ? "llamafactory" : ollamaId(properties.getOllama().getModel());
    }
    public String resolveId(String selection) {
        String id = AiModelContext.validate(selection);
        if (id.equals("default")) id = configuredId();
        if (!id.equals("llamafactory") && !installedOllamaModels().containsKey(id))
            throw new BusinessException(400, "所选模型未安装或已不可用，请重新选择。");
        return id;
    }
    public AiModelProvider provider(String selection) {
        String id = resolveId(selection);
        if (id.equals("llamafactory")) {
            return providers.computeIfAbsent(id, key -> new LlamaFactoryProvider(properties, mapper));
        }
        String model = installedOllamaModels().get(id);
        if (model == null) throw new BusinessException(400, "所选模型未安装或已不可用，请重新选择。");
        String finalModel = model;
        return providers.computeIfAbsent(id, key -> {
            AiProperties isolated = mapper.convertValue(mapper.valueToTree(properties), AiProperties.class);
            isolated.getOllama().setModel(finalModel);
            return new OllamaProvider(isolated, mapper);
        });
    }

    private List<Map<String, Object>> discover(boolean allowStart) {
        JsonNode llama = get(properties.getLlamaFactory().getBaseUrl() + "/models", properties.getLlamaFactory().getApiKey());
        boolean llamaOnline = false;
        for (JsonNode row : llama.path("data")) if (properties.getLlamaFactory().getModel().equals(row.path("id").asText())) llamaOnline = true;
        JsonNode tags = get(properties.getOllama().getBaseUrl() + "/api/tags", "");
        Set<String> onlineModels = new HashSet<>();
        for (JsonNode row : tags.path("models")) onlineModels.add(row.path("name").asText());
        List<Map<String, Object>> models = new ArrayList<>();
        boolean installedLlama = llamaInstalled();
        if (llamaOnline || installedLlama) models.add(view("llamafactory", "知度微调 · " + properties.getLlamaFactory().getModel(), "llamafactory", llamaOnline,
            allowStart && installedLlama && startableService(properties.getLlamaFactory().getBaseUrl(), 8000)));
        Map<String, String> installed = installedOllamaModels(tags);
        installed.forEach((id, name) -> models.add(view(id, name, "ollama", onlineModels.contains(name), allowStart && startableService(properties.getOllama().getBaseUrl(), 11434) && ollamaInstalled())));
        return models;
    }
    private boolean startableService(String url, int port) {
        try { return LocalModelAccess.localService(url) && URI.create(url).getPort() == port; }
        catch (RuntimeException invalid) { return false; }
    }
    private Map<String, Object> view(String id, String label, String provider, boolean online, boolean canStart) {
        long startedAt = starting.getOrDefault(provider, 0L);
        if (online) { starting.remove(provider); startErrors.remove(provider); }
        if (startedAt > 0 && System.currentTimeMillis() - startedAt > 240000L) {
            starting.remove(provider); startErrors.put(provider, "服务未能在规定时间内就绪，请查看本机启动日志后重试。");
        }
        boolean pending = !online && starting.containsKey(provider);
        String reason = online ? "服务已就绪" : pending ? "正在加载本机模型，请稍候" : startErrors.getOrDefault(provider, "服务尚未运行");
        return Map.of("id", id, "label", label, "provider", provider, "available", online && properties.isEnabled(),
            "status", online ? "ready" : pending ? "starting" : "offline", "canStart", !online && !pending && canStart,
            "reason", reason, "installed", true);
    }

    public synchronized Map<String, Object> start(HttpServletRequest request, String id) {
        if (!localStartEnabled || !LocalModelAccess.allowed(request)) throw new BusinessException(403, "模型启动仅在已开启的本机学习环境中可用。");
        if (!properties.isEnabled()) throw new BusinessException(503, "AI 功能尚未启用，请使用 AI 启动配置。");
        List<Map<String, Object>> models = discover(startupSupported());
        Map<String, Object> model = models.stream().filter(m -> id.equals(m.get("id"))).findFirst().orElseThrow(() -> new BusinessException(404, "模型不在本机已安装列表中。"));
        if (Boolean.TRUE.equals(model.get("available")) || "starting".equals(model.get("status"))) return model;
        if (!Boolean.TRUE.equals(model.get("canStart"))) throw new BusinessException(403, "当前模型不支持从此环境启动。");
        String provider = String.valueOf(model.get("provider"));
        Path script = root.resolve("scripts/start-ai-model.ps1").normalize();
        if (!Files.isRegularFile(script) || !script.startsWith(root)) throw new BusinessException(503, "本机启动脚本暂不可用。");
        starting.put(provider, System.currentTimeMillis()); startErrors.remove(provider);
        launcher.submit(() -> launch(provider, script));
        return view(id, String.valueOf(model.get("label")), provider, false, false);
    }
    protected void launch(String provider, Path script) {
        try {
            Path logs = root.resolve(".runtime/model-start"); Files.createDirectories(logs);
            ProcessBuilder builder = new ProcessBuilder("powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-File", script.toString(), "-Provider", provider)
                .directory(root.toFile()).redirectErrorStream(true).redirectOutput(logs.resolve(provider + ".log").toFile());
            // Discovery and startup share the same directory, including IDE launches without OLLAMA_MODELS.
            if (provider.equals("ollama")) builder.environment().put("OLLAMA_MODELS", ollamaModelsRoot().toString());
            Process process = builder.start();
            if (!process.waitFor(30, TimeUnit.SECONDS) || process.exitValue() != 0) {
                starting.remove(provider); startErrors.put(provider, "启动未完成，请检查本机启动日志后重试。");
            }
        } catch (Exception error) {
            starting.remove(provider); startErrors.put(provider, "本机模型服务启动失败，请检查安装情况。");
            if (error instanceof InterruptedException) Thread.currentThread().interrupt();
        }
    }
    protected JsonNode get(String url, String key) {
        try {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMillis(1100)).GET();
            if (key != null && !key.isBlank()) request.header("Authorization", "Bearer " + key);
            HttpResponse<String> response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
            return response.statusCode() == 200 ? mapper.readTree(response.body()) : mapper.createObjectNode();
        } catch (Exception unavailable) { if (unavailable instanceof InterruptedException) Thread.currentThread().interrupt(); return mapper.createObjectNode(); }
    }
    protected Map<String, String> installedOllamaModels() { return installedOllamaModels(get(properties.getOllama().getBaseUrl() + "/api/tags", "")); }
    protected Map<String, String> installedOllamaModels(JsonNode tags) {
        Map<String, String> installed = new LinkedHashMap<>();
        for (JsonNode model : tags.path("models")) addModel(installed, model.path("name").asText());
        if (LocalModelAccess.localService(properties.getOllama().getBaseUrl())) {
            Path manifests = ollamaModelsRoot().resolve("manifests");
            if (Files.isDirectory(manifests)) try (var paths = Files.walk(manifests, 6)) {
                paths.filter(Files::isRegularFile).limit(100).forEach(file -> {
                    Path relative = manifests.relativize(file);
                    if (relative.getNameCount() >= 4) {
                        String namespace = relative.getName(1).toString(), name = relative.getName(2).toString(), tag = relative.getName(3).toString();
                        if (Files.isRegularFile(file) && file.toFile().length() > 0) addModel(installed, (namespace.equals("library") ? "" : namespace + "/") + name + ":" + tag);
                    }
                });
            } catch (IOException ignored) { /* Offline manifests are optional; online discovery remains available. */ }
        }
        return installed;
    }
    private Path ollamaModelsRoot() {
        String directory = modelsDirectory == null || modelsDirectory.isBlank() ? System.getenv("OLLAMA_MODELS") : modelsDirectory;
        return directory == null || directory.isBlank() ? Path.of(System.getProperty("user.home"), ".ollama", "models") : Path.of(directory).toAbsolutePath().normalize();
    }
    protected boolean startupSupported() {
        return System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("windows")
            && Files.isRegularFile(root.resolve("scripts/start-ai-model.ps1"));
    }
    private void addModel(Map<String, String> models, String name) {
        if (name != null && !name.isBlank() && name.length() <= 140 && !name.toLowerCase(Locale.ROOT).contains("embed")) models.put(ollamaId(name), name);
    }
    static String ollamaId(String name) { return "ollama-" + Base64.getUrlEncoder().withoutPadding().encodeToString(name.getBytes(StandardCharsets.UTF_8)); }
    protected boolean llamaInstalled() {
        if (root == null) return false;
        Path config = root.resolve("deploy/llamafactory/zhidu-local.yaml");
        if (!Files.isRegularFile(config)) return false;
        try {
            List<String> lines = Files.readAllLines(config); boolean base = false, adapter = false;
            for (String line : lines) {
                if (line.startsWith("model_name_or_path:")) base = Files.isDirectory(Path.of(line.substring(line.indexOf(':') + 1).trim()));
                if (line.startsWith("adapter_name_or_path:")) adapter = Files.isDirectory(Path.of(line.substring(line.indexOf(':') + 1).trim()));
            }
            return base && adapter && Files.isRegularFile(root.resolve("scripts/start-llamafactory.ps1"));
        } catch (Exception absent) { return false; }
    }
    protected boolean ollamaInstalled() {
        Path executable = Path.of(System.getProperty("user.home"), "AppData", "Local", "Programs", "Ollama", "ollama.exe");
        return Files.isRegularFile(executable);
    }
    @PreDestroy public void close() {
        launcher.shutdownNow();
        providers.values().forEach(provider -> {
            if (provider instanceof LlamaFactoryProvider llama) llama.close();
            if (provider instanceof OllamaProvider ollama) ollama.close();
        });
    }
}
