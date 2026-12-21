package com.learning.platform.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.ai.context.Neo4jLearningContextService;
import com.learning.platform.ai.practice.ReinforcementEvidenceService;
import com.learning.platform.exception.BusinessException;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** A live, owner-scoped projection of authored course/topic mappings and governed prerequisites. */
@Service
public class CourseKnowledgeMapService {
    private final JdbcTemplate jdbc;
    private final CourseContentValidationService validation;
    private final KnowledgeTaxonomyService taxonomy;
    private final Neo4jLearningContextService graph;
    private final ObjectMapper mapper;
    private ReinforcementEvidenceService reinforcement;

    @org.springframework.beans.factory.annotation.Autowired
    public void setReinforcement(ReinforcementEvidenceService reinforcement) { this.reinforcement = reinforcement; }

    public CourseKnowledgeMapService(JdbcTemplate jdbc, CourseContentValidationService validation,
        KnowledgeTaxonomyService taxonomy, Neo4jLearningContextService graph, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.validation = validation;
        this.taxonomy = taxonomy;
        this.graph = graph;
        this.mapper = mapper;
    }

    public Map<String, Object> build(long userId, Map<String, Object> path, Long focusCourseId) {
        Map<Long, Map<String, Object>> catalog = new LinkedHashMap<>();
        for (var row : jdbc.queryForList("""
            select r.id courseId,r.title,coalesce(cat.name,r.subject) categoryName,
              coalesce(d.name,r.subject) directionName,s.stage_code learningStage
            from resources r join courses c on c.legacy_resource_id=r.id
            left join categories cat on cat.id=r.category_id left join directions d on d.id=r.direction_id
            left join course_learning_stages s on s.resource_id=r.id
            where r.status=1 and r.review_status='approved' and r.lifecycle_status='active' order by r.id
            """)) {
            long id = number(row.get("courseId"));
            if (!validation.validatePublic(id).isContentComplete()) continue;
            var course = new LinkedHashMap<>(row);
            course.put("learningStage", row.get("learningStage") == null ? LearningStages.infer(row.get("title"), "") : row.get("learningStage"));
            catalog.put(id, course);
        }
        if (focusCourseId != null && !catalog.containsKey(focusCourseId)) throw new BusinessException(404, "课程不存在或暂不可学习。");

        Map<Long, Map<String, Object>> lessons = new LinkedHashMap<>();
        Map<String, ReinforcementEvidenceService.Feedback> feedback = reinforcement == null ? Map.of() : reinforcement.feedback(userId);
        for (var row : jdbc.queryForList("""
            select r.id courseId,l.id lessonId,l.title,l.lesson_type lessonType,l.duration_seconds durationSeconds,
              ch.id chapterId,ch.title chapterTitle,ch.sort_order chapterOrder,l.sort_order lessonOrder,
              coalesce(p.progress_percent,0) progressPercent,coalesce(p.completed,0) completed,
              p.last_studied_at lastStudiedAt,q.quiz_id quizId,q.score quizScore,q.submitted_at quizSubmittedAt,q.practice_scope quizScope
            from resources r join courses c on c.legacy_resource_id=r.id
            join course_chapters ch on ch.course_id=c.id join course_lessons l on l.chapter_id=ch.id
            left join lesson_progress p on p.lesson_id=l.id and p.user_id=?
            left join ai_practice_sessions q on q.id=(select max(q2.id) from ai_practice_sessions q2
              where q2.user_id=? and q2.lesson_id=l.id and q2.practice_scope in ('lesson','smart') and q2.submitted_at is not null)
            where r.status=1 and r.review_status='approved' and r.lifecycle_status='active'
              and ch.status='published' and l.status='published'
            order by r.id,ch.sort_order,ch.id,l.sort_order,l.id
            """, userId, userId)) {
            if (!catalog.containsKey(number(row.get("courseId")))) continue;
            var lesson = new LinkedHashMap<>(row);
            var corrected = feedback.get(Objects.toString(lesson.remove("quizId"), ""));
            if (corrected != null) {
                lesson.put("quizScore", corrected.score());
                lesson.put("quizSubmittedAt", corrected.submittedAt());
            }
            lesson.put("completed", Boolean.TRUE.equals(row.get("completed")) || number(row.get("completed")) == 1);
            lesson.put("progressPercent", Boolean.TRUE.equals(lesson.get("completed")) ? 100L : Math.max(0, Math.min(99, number(row.get("progressPercent")))));
            lesson.put("topicIds", new ArrayList<String>());
            lessons.put(number(row.get("lessonId")), lesson);
        }
        applyCourseAssessments(lessons, jdbc.queryForList("""
            select course_id courseId,questions_json questionsJson,answers_json answersJson,submitted_at submittedAt
            from ai_practice_sessions where user_id=? and practice_scope='course' and submitted_at is not null
            order by submitted_at desc,id desc limit 200
            """, userId));
        Map<String, Map<String, Object>> taxonomyByKey = new LinkedHashMap<>();
        Map<String, String> scopedKeys = new HashMap<>();
        for (var row : taxonomy.flattened()) {
            if (number(row.get("level")) != 3) continue;
            String[] names = text(row.get("path")).split(" > ", 3);
            if (names.length != 3) continue;
            String id = text(row.get("key"));
            scopedKeys.put(scope(names[0], names[1], names[2]), id);
            taxonomyByKey.put(id, Map.of("id", id, "title", names[2], "categoryName", names[0], "directionName", names[1],
                "learningStage", row.getOrDefault("learningStage", "foundation")));
        }
        Map<Long, List<Map<String, Object>>> authored = new HashMap<>();
        for (var row : jdbc.queryForList("""
            select lesson_id lessonId,category_name categoryName,direction_name directionName,topic_title title
            from lesson_knowledge_topics
            union
            select u.video_lesson_id lessonId,kt.category_name categoryName,kt.direction_name directionName,kt.topic_title title
            from catalog_learning_upgrades u join lesson_knowledge_topics kt on kt.lesson_id=u.article_lesson_id
            where u.video_lesson_id is not null
            """)) authored.computeIfAbsent(number(row.get("lessonId")), ignored -> new ArrayList<>()).add(row);
        Map<String, Map<String, Object>> topics = new LinkedHashMap<>();
        for (var lesson : lessons.values()) {
            var course = catalog.get(number(lesson.get("courseId")));
            List<Map<String, Object>> mappings = authored.getOrDefault(number(lesson.get("lessonId")), List.of());
            if (mappings.isEmpty()) mappings = List.of(Map.of("title", lesson.get("title"), "categoryName", course.get("categoryName"), "directionName", course.get("directionName")));
            // Concept aliases describe the lesson's knowledge; its display title remains on the actual lesson.
            boolean hasConcept = mappings.stream().anyMatch(row -> !text(row.get("title")).equals(text(lesson.get("title"))));
            for (var mapping : mappings) {
                if (hasConcept && text(mapping.get("title")).equals(text(lesson.get("title")))) continue;
                String scoped = scope(mapping.get("categoryName"), mapping.get("directionName"), mapping.get("title"));
                String key = scopedKeys.getOrDefault(scoped, "catalog-topic:" + Base64.getUrlEncoder().withoutPadding().encodeToString(scoped.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
                var topic = topics.computeIfAbsent(key, ignored -> topic(key, mapping, course.get("learningStage")));
                ids(topic, "lessonIds").add(number(lesson.get("lessonId")));
                ids(topic, "courseIds").add(number(lesson.get("courseId")));
                strings(lesson, "topicIds").add(key);
            }
        }
        var selected = new LinkedHashSet<Long>();
        var unmapped = new ArrayList<Map<String, Object>>();
        for (var node : maps(path.get("nodes"))) {
            long courseId = number(node.get("courseId"));
            if (catalog.containsKey(courseId)) selected.add(courseId);
            else unmapped.add(Map.of("title", text(node.get("title")), "reason", courseId > 0 ? "关联课程暂不可学习" : "原计划未关联具体课程"));
        }
        Set<Long> planned = new LinkedHashSet<>(selected);
        if (focusCourseId != null) { selected.clear(); selected.add(focusCourseId); }
        if (selected.isEmpty()) lessons.values().stream()
            .filter(lesson -> lesson.get("lastStudiedAt") != null)
            .sorted(Comparator.comparing((Map<String, Object> lesson) -> text(lesson.get("lastStudiedAt"))).reversed())
            .map(lesson -> number(lesson.get("courseId"))).distinct().limit(4).forEach(selected::add);
        long focus = focusCourseId != null ? focusCourseId : selected.stream().findFirst().orElse(0L);
        Set<String> selectedTopics = new LinkedHashSet<>();
        for (var topic : topics.values()) if (ids(topic, "courseIds").stream().anyMatch(selected::contains)) selectedTopics.add(text(topic.get("id")));

        List<Map<String, Object>> governed = jdbc.queryForList("""
            select prerequisite_key source,target_key target,source_reference sourceReference
            from knowledge_prerequisites order by subject,id
            """);
        var graphContext = graph.coursePrerequisites(new ArrayList<>(selected));
        Set<String> graphPairs = new HashSet<>();
        if (graphContext != null) for (var relation : graphContext.getRelations()) graphPairs.add(text(relation.get("source")) + "\n" + text(relation.get("target")));
        // Expand real upstream prerequisites transitively, without turning lesson order into prerequisites.
        boolean changed;
        do {
            changed = false;
            for (var relation : governed) {
                String source = text(relation.get("source")), target = text(relation.get("target"));
                if (selectedTopics.contains(target) && taxonomyByKey.containsKey(source) && taxonomyByKey.containsKey(target)) changed |= selectedTopics.add(source);
            }
        } while (changed);
        List<Map<String, Object>> relations = new ArrayList<>();
        for (var relation : governed) {
            String source = text(relation.get("source")), target = text(relation.get("target"));
            if (!selectedTopics.contains(source) || !selectedTopics.contains(target) || !taxonomyByKey.containsKey(source) || !taxonomyByKey.containsKey(target)) continue;
            var edge = new LinkedHashMap<>(relation);
            edge.put("type", "PREREQUISITE_OF");
            edge.put("sourceType", graphPairs.contains(source + "\n" + target) ? "neo4j" : "catalog");
            relations.add(edge);
        }
        for (String key : selectedTopics) if (!topics.containsKey(key) && taxonomyByKey.containsKey(key)) topics.put(key, topic(key, taxonomyByKey.get(key), taxonomyByKey.get(key).get("learningStage")));
        topics.entrySet().removeIf(entry -> !selectedTopics.contains(entry.getKey()));
        Set<Long> displayedCourses = new LinkedHashSet<>(selected);
        for (var topic : topics.values()) {
            summarizeTopic(topic, lessons);
            displayedCourses.addAll(ids(topic, "courseIds"));
        }
        List<Map<String, Object>> courses = new ArrayList<>();
        // Catalogue order stays fixed; choosing a focus course changes selection, never its card position.
        for (long courseId : catalog.keySet()) {
            if (!displayedCourses.contains(courseId)) continue;
            var source = catalog.get(courseId);
            if (source == null) continue;
            var course = new LinkedHashMap<>(source);
            List<Map<String, Object>> courseLessons = lessons.values().stream().filter(lesson -> number(lesson.get("courseId")) == courseId).toList();
            course.put("lessons", courseLessons);
            course.put("inPlan", planned.contains(courseId));
            course.put("completedLessons", courseLessons.stream().filter(lesson -> Boolean.TRUE.equals(lesson.get("completed"))).count());
            course.put("totalLessons", courseLessons.size());
            course.put("progressPercent", courseLessons.isEmpty() ? 0 : Math.round((float) courseLessons.stream().mapToLong(lesson -> number(lesson.get("progressPercent"))).sum() / courseLessons.size()));
            courses.add(course);
        }
        var result = new LinkedHashMap<String, Object>();
        result.put("version", 1);
        result.put("path", path);
        result.put("focusCourseId", focus == 0 ? null : focus);
        result.put("courses", courses);
        result.put("availableCourses", new ArrayList<>(catalog.values()));
        result.put("topics", new ArrayList<>(topics.values()));
        result.put("relations", relations);
        result.put("unmappedSteps", unmapped);
        result.put("graphAvailable", graphContext != null && graphContext.isAvailable());
        result.put("graphRelationCount", relations.stream().filter(edge -> "neo4j".equals(edge.get("sourceType"))).count());
        result.put("updatedAt", Instant.now().toString());
        result.put("recommendation", recommend(focus, topics, lessons, relations));
        return result;
    }

    static Map<String, Object> recommend(long focus, Map<String, Map<String, Object>> topics,
        Map<Long, Map<String, Object>> lessons, List<Map<String, Object>> relations) {
        var candidates = lessons.values().stream().filter(lesson -> number(lesson.get("courseId")) == focus).toList();
        Map<String, Object> next = candidates.stream().filter(lesson -> lesson.get("quizScore") instanceof Number && number(lesson.get("quizScore")) < 80).findFirst()
            .orElseGet(() -> candidates.stream().filter(lesson -> !Boolean.TRUE.equals(lesson.get("completed"))).findFirst().orElse(null));
        if (next == null) next = candidates.stream().filter(lesson -> !(lesson.get("quizScore") instanceof Number)).findFirst().orElse(candidates.isEmpty() ? null : candidates.get(0));
        if (next == null) return Map.of();
        String topicId = strings(next, "topicIds").stream().findFirst().orElse("");
        var directTopics = new LinkedHashSet<>(strings(next, "topicIds"));
        var prerequisites = new LinkedHashSet<String>(directTopics);
        boolean changed;
        do {
            changed = false;
            for (var edge : relations) if (prerequisites.contains(text(edge.get("target")))) changed |= prerequisites.add(text(edge.get("source")));
        } while (changed);
        prerequisites.removeAll(directTopics);
        Set<String> unfinished = new HashSet<>();
        for (String key : prerequisites) if (topics.containsKey(key) && (number(topics.get(key).get("progressPercent")) < 100 || "review".equals(topics.get(key).get("state"))) && !ids(topics.get(key), "lessonIds").isEmpty()) unfinished.add(key);
        for (String key : prerequisites) {
            var topic = topics.get(key);
            if (topic == null || !unfinished.contains(key)) continue;
            if (relations.stream().anyMatch(edge -> key.equals(text(edge.get("target"))) && unfinished.contains(text(edge.get("source"))))) continue;
            var linked = ids(topic, "lessonIds").stream().map(lessons::get).filter(Objects::nonNull).toList();
            boolean review = "review".equals(topic.get("state"));
            var prerequisite = review ? linked.stream().filter(lesson -> lesson.get("quizScore") instanceof Number && number(lesson.get("quizScore")) < 80).findFirst().orElse(null)
                : linked.stream().filter(lesson -> !Boolean.TRUE.equals(lesson.get("completed"))).findFirst().orElse(null);
            if (prerequisite != null) return action(prerequisite, key, (review ? "先巩固前置知识：" : "先补前置知识：") + topic.get("title"), review ? "先修知识的最近关联测验未达到80分，建议复习并自测，再继续当前课程。" : "图谱中的先修知识尚未学完，建议先完成对应课时。", review ? "practice" : "prerequisite");
        }
        boolean review = next.get("quizScore") instanceof Number && number(next.get("quizScore")) < 80;
        boolean done = Boolean.TRUE.equals(next.get("completed"));
        return action(next, topicId, review ? "巩固：" + next.get("title") : done ? "学习后自测：" + next.get("title") : "继续学习：" + next.get("title"),
            review ? "最近一次自测未达到80分，先复习对应知识，再检验理解。" : done ? "课时已学完，学习进度与测验掌握情况分别记录。" : "从这节未完成课时继续，完成后回到图谱查看知识进展。", review || done ? "practice" : "learn");
    }

    private static Map<String, Object> action(Map<String, Object> lesson, String topicId, String title, String reason, String kind) {
        return Map.of("courseId", lesson.get("courseId"), "lessonId", lesson.get("lessonId"), "topicId", topicId, "title", title, "reason", reason, "kind", kind);
    }

    static void summarizeTopic(Map<String, Object> topic, Map<Long, Map<String, Object>> lessons) {
        Map<Long, List<Map<String, Object>>> groups = new LinkedHashMap<>();
        for (long id : ids(topic, "lessonIds")) {
            var lesson = lessons.get(id);
            if (lesson != null) groups.computeIfAbsent(number(lesson.get("courseId")), ignored -> new ArrayList<>()).add(lesson);
        }
        int progress = 0, lowestScore = 101, tested = 0;
        boolean mastered = false;
        for (var group : groups.values()) {
            int value = (int) Math.round(group.stream().mapToLong(lesson -> number(lesson.get("progressPercent"))).average().orElse(0));
            boolean complete = group.stream().allMatch(lesson -> Boolean.TRUE.equals(lesson.get("completed")));
            progress = Math.max(progress, complete ? 100 : Math.min(99, value));
            mastered |= complete && group.stream().anyMatch(lesson -> lesson.get("quizScore") instanceof Number)
                && group.stream().filter(lesson -> lesson.get("quizScore") instanceof Number).allMatch(lesson -> number(lesson.get("quizScore")) >= 80);
            for (var lesson : group) if (lesson.get("quizScore") instanceof Number) {
                tested++;
                lowestScore = Math.min(lowestScore, (int) number(lesson.get("quizScore")));
            }
        }
        topic.put("progressPercent", progress);
        topic.put("testedLessons", tested);
        topic.put("quizScore", tested == 0 ? null : lowestScore);
        topic.put("state", tested > 0 && lowestScore < 80 ? "review" : mastered ? "mastered" : progress >= 100 ? "learned" : progress > 0 ? "learning" : "not_started");
    }

    /** Course tests carry sourceLessonId per question: propagate only submitted, attributable evidence. */
    void applyCourseAssessments(Map<Long, Map<String, Object>> lessons, List<Map<String, Object>> sessions) {
        Set<Long> handled = new HashSet<>();
        for (var session : sessions) {
            if (session.get("submittedAt") == null) continue;
            try {
                var questions = mapper.readTree(text(session.get("questionsJson")));
                var answers = mapper.readTree(text(session.get("answersJson")));
                if (!questions.isArray() || !answers.isArray() || questions.size() != answers.size()) continue;
                Map<Long, int[]> groups = new LinkedHashMap<>();
                for (int i = 0; i < questions.size(); i++) {
                    var question = questions.get(i);
                    long id = question.path("sourceLessonId").asLong(0);
                    var lesson = lessons.get(id);
                    if (lesson == null || number(lesson.get("courseId")) != number(session.get("courseId")) || question.path("answer").asText("").isBlank()) continue;
                    int[] totals = groups.computeIfAbsent(id, ignored -> new int[2]);
                    totals[1]++;
                    if (question.path("answer").asText().equalsIgnoreCase(answers.get(i).asText(""))) totals[0]++;
                }
                for (var group : groups.entrySet()) {
                    long id = group.getKey();
                    if (!handled.add(id)) continue;
                    var lesson = lessons.get(id);
                    if (instant(lesson.get("quizSubmittedAt")).isAfter(instant(session.get("submittedAt")))) continue;
                    lesson.put("quizScore", group.getValue()[0] * 100 / group.getValue()[1]);
                    lesson.put("quizSubmittedAt", session.get("submittedAt"));
                    lesson.put("quizScope", "course");
                    lesson.put("quizQuestionCount", group.getValue()[1]);
                }
            } catch (com.fasterxml.jackson.core.JsonProcessingException ignored) {
                // A malformed historical session is missing evidence, never a fabricated zero score.
            }
        }
    }

    private static Instant instant(Object value) {
        if (value instanceof java.util.Date date) return date.toInstant();
        try { return Instant.parse(text(value)); } catch (RuntimeException ignored) { return Instant.MIN; }
    }

    private static Map<String, Object> topic(String key, Map<String, Object> row, Object stage) {
        var topic = new LinkedHashMap<String, Object>();
        topic.put("id", key);
        topic.put("title", row.get("title"));
        topic.put("categoryName", row.get("categoryName"));
        topic.put("directionName", row.get("directionName"));
        topic.put("learningStage", stage == null || text(stage).isBlank() ? LearningStages.infer(row.get("title"), "") : stage);
        topic.put("lessonIds", new LinkedHashSet<Long>());
        topic.put("courseIds", new LinkedHashSet<Long>());
        return topic;
    }

    @SuppressWarnings("unchecked") private static Set<Long> ids(Map<String, Object> row, String key) { return (Set<Long>) row.get(key); }
    @SuppressWarnings("unchecked") private static List<String> strings(Map<String, Object> row, String key) { return (List<String>) row.get(key); }
    @SuppressWarnings("unchecked") private static List<Map<String, Object>> maps(Object value) { return value instanceof List ? (List<Map<String, Object>>) value : List.of(); }
    private static String scope(Object category, Object direction, Object title) { return text(category) + "\u0000" + text(direction) + "\u0000" + text(title); }
    private static String text(Object value) { return Objects.toString(value, "").trim(); }
    private static long number(Object value) { return value instanceof Number ? ((Number) value).longValue() : 0; }
}
