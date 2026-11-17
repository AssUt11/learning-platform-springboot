package com.learning.platform.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.ai.context.Neo4jLearningContextService;
import com.learning.platform.ai.context.KnowledgePrerequisiteGovernanceService;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

class CatalogGraphSyncServiceTest {

    @Test
    @SuppressWarnings("unchecked")
    void syncsAuthoredConceptsForBothVideoAndArticleIntoCourseCoverage() {
        var jdbc = mock(JdbcTemplate.class);
        var taxonomy = mock(KnowledgeTaxonomyService.class);
        var graph = mock(Neo4jLearningContextService.class);
        var validation = mock(CourseContentValidationService.class);
        var complete = mock(com.learning.platform.vo.CourseContentValidationResult.class);
        when(complete.isContentComplete()).thenReturn(true);
        when(validation.validatePublic(12L)).thenReturn(complete);
        when(taxonomy.flattened()).thenReturn(List.of(Map.of("path", "软件工程 > Java", "key", "software/java"), Map.of("path", "软件工程 > Java > 面向对象", "key", "software/java/面向对象")));
        when(jdbc.queryForMap(anyString())).thenReturn(Map.of("status", "failed", "payload_hash", "old"));
        when(jdbc.queryForList(anyString())).thenAnswer(call -> {
            String sql = call.getArgument(0);
            if (sql.contains("from lesson_knowledge_topics")) return List.of(Map.of("lessonId", 101L, "categoryName", "软件工程", "directionName", "Java", "title", "面向对象"), Map.of("lessonId", 102L, "categoryName", "软件工程", "directionName", "Java", "title", "面向对象"));
            if (sql.contains("from resources r")) return List.of(Map.of("courseId", 20L, "publicCourseId", 12L, "title", "Java课程", "categoryName", "软件工程", "directionName", "Java", "status", 1, "reviewStatus", "approved"));
            return List.of();
        });
        when(jdbc.queryForList(anyString(), eq(20L))).thenAnswer(call -> ((String) call.getArgument(0)).contains("from course_lessons") ? List.of(Map.of("id", 101L, "title", "图文精讲"), Map.of("id", 102L, "title", "配套视频")) : List.of());
        when(graph.syncCourseCatalog(anyMap())).thenReturn(true);
        var prerequisites = mock(KnowledgePrerequisiteGovernanceService.class);
        new CatalogGraphSyncService(jdbc, new ObjectMapper(), taxonomy, graph, validation, prerequisites, true).sync(true);
        verify(prerequisites).syncAll();
        var capture = ArgumentCaptor.forClass(Map.class);
        verify(graph).syncCourseCatalog(capture.capture());
        var topics = (List<Map<String, Object>>) capture.getValue().get("topics");
        assertEquals(2, topics.size());
        assertEquals(Set.of(101L, 102L), topics.stream().map(row -> row.get("lessonId")).collect(java.util.stream.Collectors.toSet()));
        assertTrue(topics.stream().allMatch(row -> "software/java/面向对象".equals(row.get("key"))));
    }

    @Test
    void failedGraphWriteRemainsRetryableAndOnlySuccessfulWritesSaveTheHash() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        KnowledgeTaxonomyService taxonomy = mock(KnowledgeTaxonomyService.class);
        Neo4jLearningContextService graph = mock(Neo4jLearningContextService.class);
        var prerequisites = mock(KnowledgePrerequisiteGovernanceService.class);
        when(jdbc.queryForMap(anyString())).thenReturn(
            Map.of("status", "failed", "payload_hash", "old")
        );
        when(taxonomy.flattened()).thenReturn(List.of());
        when(jdbc.queryForList(anyString())).thenReturn(List.of());
        when(graph.syncCourseCatalog(anyMap())).thenReturn(false, true);
        var service = new CatalogGraphSyncService(
            jdbc,
            new ObjectMapper(),
            taxonomy,
            graph,
            mock(CourseContentValidationService.class),
            prerequisites,
            true
        );
        service.sync(false);
        verify(jdbc).update(contains("status='failed'"));
        verify(jdbc, never()).update(contains("payload_hash=?"), any(), any(), any());
        verifyNoInteractions(prerequisites);
        service.sync(false);
        verify(graph, times(2)).syncCourseCatalog(anyMap());
        verify(prerequisites).syncAll();
        verify(jdbc).update(contains("payload_hash=?"), matches("[0-9a-f]{64}"), eq(0), eq(0));
    }
}
