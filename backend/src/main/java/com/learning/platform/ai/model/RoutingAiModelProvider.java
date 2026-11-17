package com.learning.platform.ai.model;

import com.fasterxml.jackson.databind.JsonNode;
import com.learning.platform.ai.domain.*;
import java.util.*;
import java.util.function.Consumer;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

@Component @Primary
public class RoutingAiModelProvider implements AiModelProvider {
    private final AiModelCatalog catalog;
    public RoutingAiModelProvider(AiModelCatalog catalog) { this.catalog = catalog; }
    public String selectedModelId() { return catalog.resolveId(AiModelContext.current()); }
    private AiModelProvider selected() { return catalog.provider(AiModelContext.current()); }
    public String providerCode() { return selected().providerCode(); }
    public String modelCode() { return selected().modelCode(); }
    public Map<String, Object> health() { return selected().health(); }
    public boolean requiresPrefetchedEvidence() { return selected().requiresPrefetchedEvidence(); }
    public JsonNode chatTurn(List<Map<String, Object>> messages, List<Map<String, Object>> tools, boolean jsonOutput, AiCancellation cancellation) throws Exception { return selected().chatTurn(messages, tools, jsonOutput, cancellation); }
    public AiUsage chatStream(AiProviderRequest request, Consumer<String> consumer, AiCancellation cancellation) throws Exception { return selected().chatStream(request, consumer, cancellation); }
}
