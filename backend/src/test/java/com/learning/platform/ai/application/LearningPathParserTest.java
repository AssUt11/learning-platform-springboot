package com.learning.platform.ai.application;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import com.learning.platform.pattern.RecommendationContext;
import java.util.*;
import org.junit.jupiter.api.Test;

class LearningPathParserTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private final RecommendationContext context = new RecommendationContext.Builder()
        .resources(List.of(Map.of("id", 12L)))
        .build();

    @Test
    void usesTheSameOrderedStepsForTextAndGraph() throws Exception {
        String json = mapper.writeValueAsString(
            Map.of(
                "title",
                "Java路径",
                "summary",
                "先基础后实践",
                "steps",
                List.of(
                    Map.of(
                        "title",
                        "基础",
                        "goal",
                        "理解语法",
                        "completionCriteria",
                        "完成练习",
                        "courseId",
                        12
                    ),
                    Map.of("title", "实践", "goal", "完成项目", "completionCriteria", "通过测试")
                )
            )
        );
        Map<String, Object> result = LearningPathParser.parse(
            "```json\n" + json + "\n```",
            mapper,
            context
        );
        assertEquals(
            List.of(Map.of("source", "step-1", "target", "step-2", "type", "NEXT_STEP")),
            result.get("links")
        );
        assertTrue(LearningPathParser.describe(result).contains("2. 实践"));
    }

    @Test
    void questionBasedPlansKeepOnlyUniqueNavigableStepsInTheirOriginalOrder() throws Exception {
        var guided = new RecommendationContext.Builder()
            .studyIntent(Map.of("subject", "Python", "purpose", "后端开发"))
            .resources(List.of(Map.of("id", 12L), Map.of("id", 13L)))
            .build();
        var exercise = Map.of("title", "自主练习", "goal", "复习", "completionCriteria", "练习");
        var foundation = Map.of("title", "Python", "goal", "学习语法", "completionCriteria", "作答", "courseId", 12);
        var application = Map.of("title", "SQL", "goal", "学习查询", "completionCriteria", "测验", "courseId", 13);
        String json = mapper.writeValueAsString(Map.of("title", "后端路径", "summary", "由浅入深",
            "steps", List.of(exercise, foundation, foundation, application)));
        var result = LearningPathParser.parse(json, mapper, guided);
        var nodes = (List<?>) result.get("nodes");
        assertEquals(2, nodes.size());
        assertEquals(12L, ((Map<?, ?>) nodes.get(0)).get("courseId"));
        assertEquals(13L, ((Map<?, ?>) nodes.get(1)).get("courseId"));
        assertEquals(List.of(Map.of("source", "step-1", "target", "step-2", "type", "NEXT_STEP")), result.get("links"));
        var unlinked = mapper.writeValueAsString(Map.of("title", "路径", "summary", "练习", "steps", List.of(exercise)));
        assertThrows(BusinessException.class, () -> LearningPathParser.parse(unlinked, mapper, guided));
    }

    @Test
    void rejectsUnapprovedCourseReferences() throws Exception {
        String json = mapper.writeValueAsString(
            Map.of(
                "title",
                "路径",
                "summary",
                "说明",
                "steps",
                List.of(
                    Map.of(
                        "title",
                        "基础",
                        "goal",
                        "学习",
                        "completionCriteria",
                        "练习",
                        "courseId",
                        999
                    )
                )
            )
        );
        assertThrows(BusinessException.class, () ->
            LearningPathParser.parse(json, mapper, context)
        );
    }

    @Test
    void rejectsMissingStepsAndPlainTextInsteadOfFabricatingAGraph() {
        assertThrows(BusinessException.class, () ->
            LearningPathParser.parse("文字回答", mapper, context)
        );
        assertThrows(BusinessException.class, () ->
            LearningPathParser.parse("{\"steps\":[]}", mapper, context)
        );
    }
}
