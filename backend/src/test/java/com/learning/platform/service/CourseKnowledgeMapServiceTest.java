package com.learning.platform.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.learning.platform.ai.context.Neo4jLearningContextService;
import com.learning.platform.exception.BusinessException;
import com.learning.platform.vo.CourseContentValidationResult;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class CourseKnowledgeMapServiceTest {
    final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    final KnowledgeTaxonomyService taxonomy = mock(KnowledgeTaxonomyService.class);
    final CourseContentValidationService validation = mock(CourseContentValidationService.class);
    final Neo4jLearningContextService graph = mock(Neo4jLearningContextService.class);
    final CourseKnowledgeMapService service = new CourseKnowledgeMapService(jdbc, validation, taxonomy, graph, new com.fasterxml.jackson.databind.ObjectMapper());
    static final String ROOT = "software/java/变量", MID = "software/java/对象", TARGET = "software/java/继承";
    List<Map<String, Object>> catalog, rows, mappings, edges;

    @BeforeEach void setup() {
        catalog = new ArrayList<>(List.of(Map.of("courseId", 12L, "title", "Java课程", "categoryName", "软件工程", "directionName", "Java"),
            Map.of("courseId", 13L, "title", "Python课程", "categoryName", "软件工程", "directionName", "Python")));
        rows = new ArrayList<>(List.of(lesson(12, 101, 0, false, null), lesson(12, 102, 0, false, null), lesson(12, 103, 0, false, null), lesson(13, 201, 100, true, 95)));
        mappings = new ArrayList<>(List.of(mapping(101, "Java", "变量"), mapping(102, "Java", "对象"), mapping(103, "Java", "继承"), mapping(201, "Python", "对象")));
        edges = new ArrayList<>(List.of(edge(ROOT, MID), edge(MID, TARGET)));
        when(taxonomy.flattened()).thenReturn(List.of(taxonomy(ROOT, "Java", "变量"), taxonomy(MID, "Java", "对象"), taxonomy(TARGET, "Java", "继承"), taxonomy("software/python/对象", "Python", "对象")));
        var valid = mock(CourseContentValidationResult.class);
        when(valid.isContentComplete()).thenReturn(true);
        when(validation.validatePublic(anyLong())).thenReturn(valid);
        when(graph.coursePrerequisites(anyList())).thenReturn(new Neo4jLearningContextService.CoursePrerequisiteContext(true, List.of(edge(ROOT, MID))));
        when(jdbc.queryForList(anyString())).thenAnswer(call -> {
            String sql = call.getArgument(0);
            if (sql.contains("from knowledge_prerequisites")) return edges;
            if (sql.contains("from lesson_knowledge_topics")) return mappings;
            if (sql.contains("from resources r")) return catalog;
            return List.of();
        });
        when(jdbc.queryForList(anyString(), eq(7L), eq(7L))).thenAnswer(call -> rows);
    }

    @Test void expandsOneSavedStepIntoRealLessonsAndConceptsWithoutCrossLanguageScores() {
        var saved = Map.<String, Object>of("nodes", List.of(Map.of("id", "step-1", "courseId", 12, "title", "补全Java")));
        var result = service.build(7, saved, null);
        assertEquals(3, list(result, "topics").size());
        var object = list(result, "topics").stream().filter(t -> MID.equals(t.get("id"))).findFirst().orElseThrow();
        assertNull(object.get("quizScore"));
        assertEquals("not_started", object.get("state"));
        assertEquals(Set.of(102L), object.get("lessonIds"));
        assertEquals(3, list(list(result, "courses").get(0), "lessons").size());
        assertEquals(1L, result.get("graphRelationCount"));
        assertFalse(saved.containsKey("progressPercent"));
        verify(jdbc).queryForList(contains("p.user_id=?"), eq(7L), eq(7L));
    }

    @Test void rejectsUnavailableFocusAndRemovesUnavailableCoursesAndTheirPrivateData() {
        when(validation.validatePublic(13L)).thenReturn(mock(CourseContentValidationResult.class));
        assertEquals(404, assertThrows(BusinessException.class, () -> service.build(7, Map.of(), 13L)).getCode());
        var result = service.build(7, Map.of(), 12L);
        assertEquals(1, list(result, "availableCourses").size());
        assertTrue(list(result, "topics").stream().noneMatch(t -> "Python".equals(t.get("directionName"))));
    }

    @Test void reportsMissingCourseLinksWithoutGuessingFromTheAiTitle() {
        var result = service.build(7, Map.of("nodes", List.of(Map.of("id", "step-1", "title", "补全Java课程"))), null);
        assertEquals(1, list(result, "unmappedSteps").size());
        assertTrue(list(result, "courses").isEmpty());
        assertNull(result.get("focusCourseId"));
    }

    @Test void explicitCourseFocusDoesNotMixInUnrelatedCoursesFromTheOldPlan() {
        var saved = Map.<String, Object>of("nodes", List.of(Map.of("id", "step-1", "courseId", 13L, "title", "Python")));
        var result = service.build(7, saved, 12L);
        assertTrue(list(result, "courses").stream().allMatch(course -> number(course.get("courseId")) == 12L));
        assertTrue(list(result, "topics").stream().allMatch(topic -> "Java".equals(topic.get("directionName"))));
        verify(graph).coursePrerequisites(List.of(12L));
    }

    @Test void completedStudyWithoutATestNeverBecomesMastery() {
        var topic = topic(101L);
        CourseKnowledgeMapService.summarizeTopic(topic, Map.of(101L, lesson(12, 101, 100, true, null)));
        assertEquals(100, topic.get("progressPercent"));
        assertEquals("learned", topic.get("state"));
        assertNull(topic.get("quizScore"));
    }

    @Test void choosingAnotherLinkedCourseChangesFocusWithoutReorderingTheCourseCards() {
        catalog.set(1, Map.of("courseId", 13L, "title", "Java实践", "categoryName", "软件工程", "directionName", "Java"));
        mappings.set(3, mapping(201, "Java", "对象"));
        var saved = Map.<String,Object>of("nodes", List.of(Map.of("id", "step-1", "courseId", 12L, "title", "Java课程")));
        var first = service.build(7, saved, 12L);
        var second = service.build(7, saved, 13L);
        assertEquals(12L, first.get("focusCourseId"));
        assertEquals(13L, second.get("focusCourseId"));
        assertEquals(List.of(12L,13L), list(first,"courses").stream().map(course -> number(course.get("courseId"))).toList());
        assertEquals(List.of(12L,13L), list(second,"courses").stream().map(course -> number(course.get("courseId"))).toList());
    }

    @Test void oneCompletedAlternativeCourseIsEnoughToCoverTheSameConcept() {
        var topic = topic(101L, 201L);
        CourseKnowledgeMapService.summarizeTopic(topic, Map.of(101L, lesson(12, 101, 100, true, 90), 201L, lesson(13, 201, 0, false, null)));
        assertEquals(100, topic.get("progressPercent"));
        assertEquals("mastered", topic.get("state"));
    }

    @Test void lowSubmittedScoreIsReviewAndUncompletedStudyCannotReachOneHundred() {
        var topic = topic(101L);
        CourseKnowledgeMapService.summarizeTopic(topic, Map.of(101L, lesson(12, 101, 100, false, 79)));
        assertEquals(99, topic.get("progressPercent"));
        assertEquals("review", topic.get("state"));
    }

    @Test void recommendsTheEarliestUnfinishedAncestorRatherThanAnIntermediatePrerequisite() {
        rows.set(0, lesson(12, 101, 0, false, null));
        rows.set(1, lesson(12, 102, 100, true, 90));
        rows.set(2, lesson(12, 103, 100, true, 50));
        var result = service.build(7, Map.of(), 12L);
        var action = (Map<?, ?>) result.get("recommendation");
        assertEquals(101L, action.get("lessonId"));
        assertEquals("prerequisite", action.get("kind"));
    }

    @Test void prerequisitesOfEveryMappedConceptCountAndCompletedButWeakFoundationsNeedReview() {
        catalog.add(Map.of("courseId", 14L, "title", "Java前置基础", "categoryName", "软件工程", "directionName", "Java"));
        rows.set(0, lesson(14, 101, 100, true, 50));
        rows.set(1, lesson(14, 102, 100, true, 90));
        mappings.add(0, mapping(103, "Java", "无先修的另一个概念"));
        // The next unfinished lesson has two concepts; its second concept carries the prerequisite chain.
        var result = service.build(7, Map.of(), 12L);
        var action = (Map<?, ?>) result.get("recommendation");
        assertEquals(101L, action.get("lessonId"));
        assertEquals("practice", action.get("kind"));
        assertTrue(String.valueOf(action.get("title")).contains("前置知识"));
    }

    @Test void unavailableGraphUsesGovernedCurrentRelationsAndRejectsStaleGraphOnlyEdges() {
        when(graph.coursePrerequisites(anyList())).thenReturn(new Neo4jLearningContextService.CoursePrerequisiteContext(false, List.of()));
        var result = service.build(7, Map.of(), 12L);
        assertEquals(false, result.get("graphAvailable"));
        assertEquals(2, list(result, "relations").size());
        assertTrue(list(result, "relations").stream().allMatch(edge -> "catalog".equals(edge.get("sourceType"))));
        edges.remove(0);
        when(graph.coursePrerequisites(anyList())).thenReturn(new Neo4jLearningContextService.CoursePrerequisiteContext(true, List.of(edge(ROOT, MID))));
        result = service.build(7, Map.of(), 12L);
        assertEquals(1, list(result, "relations").size());
        assertEquals(0L, result.get("graphRelationCount"));
    }

    @Test void explicitVideoAndArticleMappingsShareKnowledgeWithoutDuplicatingALesson() {
        mappings.add(mapping(101, "Java", "对象"));
        mappings.add(mapping(102, "Java", "对象"));
        var result = service.build(7, Map.of(), 12L);
        var object = list(result, "topics").stream().filter(t -> MID.equals(t.get("id"))).findFirst().orElseThrow();
        assertEquals(Set.of(101L, 102L), object.get("lessonIds"));
    }

    @Test void courseTestResultsUpdateOnlyTheirAttributedLessonsAndKeepAnswerContentPrivate() {
        var lessons = new LinkedHashMap<Long, Map<String, Object>>();
        lessons.put(101L, lesson(12, 101, 100, true, null));
        lessons.put(102L, lesson(12, 102, 100, true, null));
        lessons.put(201L, lesson(13, 201, 0, false, null));
        service.applyCourseAssessments(lessons, List.of(Map.of("courseId", 12L, "submittedAt", "2026-11-15T10:00:00Z", "questionsJson", "[{\"sourceLessonId\":101,\"answer\":0},{\"sourceLessonId\":101,\"answer\":1},{\"sourceLessonId\":201,\"answer\":2}]", "answersJson", "[0,0,2]")));
        assertEquals(50, lessons.get(101L).get("quizScore"));
        assertEquals(2, lessons.get(101L).get("quizQuestionCount"));
        assertNull(lessons.get(102L).get("quizScore"));
        assertNull(lessons.get(201L).get("quizScore"));
        assertFalse(lessons.get(101L).containsKey("answersJson"));
        var topic = topic(101L, 102L);
        CourseKnowledgeMapService.summarizeTopic(topic, lessons);
        assertEquals("review", topic.get("state"));
    }

    @Test void pairedVideoDoesNotNeedADuplicateQuizAndNewerLessonTestsReplaceOldCourseEvidence() {
        var article = lesson(12, 101, 100, true, 90);
        article.put("quizSubmittedAt", "2026-11-15T11:00:00Z");
        var lessons = Map.of(101L, article, 102L, lesson(12, 102, 100, true, null));
        service.applyCourseAssessments(lessons, List.of(Map.of("courseId", 12L, "submittedAt", "2026-11-15T10:00:00Z", "questionsJson", "[{\"sourceLessonId\":101,\"answer\":\"A\"}]", "answersJson", "[\"B\"]")));
        var topic = topic(101L, 102L);
        CourseKnowledgeMapService.summarizeTopic(topic, lessons);
        assertEquals(90, article.get("quizScore"));
        assertEquals("mastered", topic.get("state"));
    }

    static Map<String, Object> topic(Long... lessons) { var row = new LinkedHashMap<String, Object>(); row.put("lessonIds", new LinkedHashSet<>(Arrays.asList(lessons))); return row; }
    static Map<String, Object> lesson(long courseId, long id, int progress, boolean done, Integer score) {
        var row = new LinkedHashMap<String, Object>();
        row.put("courseId", courseId); row.put("lessonId", id); row.put("title", "课时" + id); row.put("lessonType", id % 2 == 0 ? "article" : "video");
        row.put("chapterId", 1L); row.put("chapterTitle", "基础篇"); row.put("progressPercent", progress); row.put("completed", done); row.put("quizScore", score);
        return row;
    }
    static Map<String, Object> mapping(long id, String direction, String title) { return Map.of("lessonId", id, "categoryName", "软件工程", "directionName", direction, "title", title); }
    static Map<String, Object> taxonomy(String key, String direction, String title) { return Map.of("key", key, "title", title, "path", "软件工程 > " + direction + " > " + title, "level", 3, "learningStage", "foundation"); }
    static Map<String, Object> edge(String source, String target) { return Map.of("source", source, "target", target, "sourceReference", "课程大纲"); }
    @SuppressWarnings("unchecked") static List<Map<String, Object>> list(Map<String, Object> value, String key) { return (List<Map<String, Object>>) value.get(key); }
    static long number(Object value) { return ((Number) value).longValue(); }
}
