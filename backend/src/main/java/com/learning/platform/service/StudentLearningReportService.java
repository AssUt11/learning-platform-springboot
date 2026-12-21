package com.learning.platform.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** A live report from the activity ledger and submitted answers; no model is required. */
@Service
public class StudentLearningReportService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public StudentLearningReportService(JdbcTemplate jdbc, ObjectMapper json) {
        this(jdbc, json, Clock.system(ZoneId.of("Asia/Shanghai")));
    }

    StudentLearningReportService(JdbcTemplate jdbc, ObjectMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
    }

    public Map<String, Object> report(long userId, int period) {
        if (period != 7 && period != 30) throw new BusinessException(400, "请选择近7天或近30天。");
        LocalDate end = LocalDate.now(clock), start = end.minusDays(period - 1);
        LocalDate trackingStart = jdbc.query("select started_at from learning_activity_metadata where track_key='lesson-activity-v1'",
            (rs, i) -> rs.getTimestamp(1).toLocalDateTime().toLocalDate()).stream().findFirst().orElse(end.plusDays(1));
        var trend = new LinkedHashMap<String, Map<String, Object>>();
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            var day = new LinkedHashMap<String, Object>();
            day.put("date", date.toString());
            day.put("seconds", date.isBefore(trackingStart) ? null : 0L);
            day.put("quizCount", 0);
            trend.put(date.toString(), day);
        }
        long seconds = 0;
        var activeDates = new HashSet<String>();
        for (var row : jdbc.queryForList("select activity_date,sum(active_seconds) seconds from learning_activity_daily where user_id=? and activity_date>=? and activity_date<=? group by activity_date", userId, start, end)) {
            String date = row.get("activity_date").toString();
            long value = number(row.get("seconds"));
            trend.get(date).put("seconds", value);
            seconds += value;
            if (value > 0) activeDates.add(date);
        }
        // Completion is a cumulative snapshot of all published lessons in courses the student studied.
        var courseRows = jdbc.queryForList("""
            select r.id courseId,r.title,count(l.id) totalLessons,sum(coalesce(p.completed,0)) completedLessons
            from resources r join courses c on c.legacy_resource_id=r.id
            join course_chapters ch on ch.course_id=c.id and ch.status='published'
            join course_lessons l on l.chapter_id=ch.id and l.status='published'
            left join lesson_progress p on p.lesson_id=l.id and p.user_id=?
            where r.status=1 and r.review_status='approved' and r.lifecycle_status='active'
              and exists(select 1 from lesson_progress px join course_lessons lx on lx.id=px.lesson_id
                join course_chapters cx on cx.id=lx.chapter_id where px.user_id=? and cx.course_id=c.id)
            group by r.id,r.title order by r.id
            """, userId, userId);
        var courses = new ArrayList<Map<String,Object>>();
        long completed = 0, total = 0;
        for (var row : courseRows) {
            var course = new LinkedHashMap<String,Object>();
            course.put("courseId", row.get("courseId")); course.put("title", row.get("title"));
            long done = number(row.get("completedLessons")), count = number(row.get("totalLessons"));
            course.put("completedLessons", done); course.put("totalLessons", count);
            completed += done; total += count;
            course.put("completionRate", rate(done, count));
            courses.add(course);
        }
        var attempts = jdbc.queryForList("""
            select id,course_id,lesson_id,practice_scope,questions_json,answers_json,submitted_at
            from ai_practice_sessions where user_id=? and submitted_at>=? and submitted_at<?
            order by submitted_at desc,id desc
            """, userId, start.atStartOfDay(), end.plusDays(1).atStartOfDay());
        // Resolve source IDs from published content, never from untrusted model output alone.
        var targets = new HashMap<Long, Map<String, Object>>();
        for (var row : jdbc.queryForList("""
            select l.id lessonId,l.title lessonTitle,r.id courseId,r.title courseTitle
            from course_lessons l join course_chapters ch on ch.id=l.chapter_id
            join courses c on c.id=ch.course_id join resources r on r.id=c.legacy_resource_id
            where r.status=1 and r.review_status='approved' and r.lifecycle_status='active'
              and ch.status='published' and l.status='published'
            """)) targets.put(number(row.get("lessonId")), Map.of("lessonId", row.get("lessonId"), "lessonTitle", row.get("lessonTitle"), "courseId", row.get("courseId"), "courseTitle", row.get("courseTitle")));
        long correct = 0, answered = 0, invalidAttempts = 0;
        var topics = new LinkedHashMap<String, Map<String, Object>>();
        var topicAttempts = new HashMap<String, Set<Long>>();
        Map<String, Object> recentQuiz = null;
        for (var attempt : attempts) {
            String date = attempt.get("submitted_at").toString().substring(0, 10);
            activeDates.add(date);
            var day = trend.get(date);
            day.put("quizCount", number(day.get("quizCount")) + 1);
            try {
                JsonNode questions = json.readTree(String.valueOf(attempt.get("questions_json")));
                JsonNode answers = json.readTree(String.valueOf(attempt.get("answers_json")));
                if (!questions.isArray() || !answers.isArray() || questions.size() != answers.size()) throw new IllegalArgumentException();
                int attemptAnswered = 0, attemptCorrect = 0;
                for (int i = 0; i < questions.size(); i++) {
                    var question = questions.get(i);
                    if (!question.path("answer").isIntegralNumber() || !answers.get(i).isIntegralNumber()
                        || question.path("answer").asInt() < 0 || question.path("answer").asInt() > 3
                        || answers.get(i).asInt() < 0 || answers.get(i).asInt() > 3) continue;
                    boolean right = question.path("answer").asInt() == answers.get(i).asInt();
                    answered++; if (right) correct++;
                    attemptAnswered++; if (right) attemptCorrect++;
                    long lessonId = question.path("sourceLessonId").asLong(0);
                    if (lessonId == 0 && !"course".equals(attempt.get("practice_scope"))) lessonId = number(attempt.get("lesson_id"));
                    if (lessonId == 0 && !question.path("sourceLessonTitle").asText().isBlank()) {
                        var matches = targets.values().stream().filter(t -> number(t.get("courseId")) == number(attempt.get("course_id"))
                            && question.path("sourceLessonTitle").asText().equals(t.get("lessonTitle"))).toList();
                        if (matches.size() == 1) lessonId = number(matches.get(0).get("lessonId"));
                    }
                    var target = targets.get(lessonId);
                    if (target == null || number(target.get("courseId")) != number(attempt.get("course_id"))) continue;
                    // The last two attempts that contain this lesson are the evidence window for each suggestion.
                    String key = String.valueOf(lessonId);
                    var ids = topicAttempts.computeIfAbsent(key, k -> new LinkedHashSet<>());
                    long id = number(attempt.get("id"));
                    if (!ids.contains(id) && ids.size() >= 2) continue;
                    ids.add(id);
                    var topic = topics.computeIfAbsent(key, k -> new LinkedHashMap<>(target));
                    topic.put("correct", number(topic.get("correct")) + (right ? 1 : 0));
                    topic.put("answered", number(topic.get("answered")) + 1);
                    topic.put("attempts", ids.size());
                }
                if (recentQuiz == null && attemptAnswered > 0 && attemptAnswered == questions.size()) {
                    recentQuiz = new LinkedHashMap<>();
                    recentQuiz.put("courseId", attempt.get("course_id"));
                    recentQuiz.put("lessonId", attempt.get("lesson_id"));
                    recentQuiz.put("scope", attempt.get("practice_scope"));
                    recentQuiz.put("submittedAt", attempt.get("submitted_at"));
                    recentQuiz.put("correct", attemptCorrect);
                    recentQuiz.put("answered", attemptAnswered);
                    // Match the integer score returned when the student submitted the quiz.
                    recentQuiz.put("score", attemptCorrect * 100L / attemptAnswered);
                    var target = targets.get(number(attempt.get("lesson_id")));
                    if (target != null && number(target.get("courseId")) == number(attempt.get("course_id"))) {
                        recentQuiz.put("lessonTitle", target.get("lessonTitle"));
                        recentQuiz.put("courseTitle", target.get("courseTitle"));
                    }
                }
            } catch (Exception missingEvidence) { invalidAttempts++; }
        }
        var weak = new ArrayList<Map<String, Object>>();
        for (var topic : topics.values()) {
            topic.put("accuracy", rate(number(topic.get("correct")), number(topic.get("answered"))));
            if (number(topic.get("accuracy")) < 80) weak.add(topic);
        }
        weak.sort(Comparator.comparingLong(row -> number(row.get("accuracy"))));
        var suggestions = new ArrayList<Map<String, Object>>();
        for (var topic : weak.stream().limit(3).toList()) {
            var suggestion = new LinkedHashMap<>(topic);
            suggestion.put("title", "复习「" + topic.get("lessonTitle") + "」");
            suggestion.put("evidence", "本期最近" + topic.get("attempts") + "次相关测验答对 " + topic.get("correct") + "/" + topic.get("answered") + " 题，正确率 " + topic.get("accuracy") + "%（复习阈值80%）。");
            suggestion.put("action", "回看对应课时，再完成一次本节测验。");
            suggestions.add(suggestion);
        }
        if (answered > 0 && suggestions.isEmpty()) suggestions.add(Map.of("title", topics.isEmpty() ? "先核对本次测验解析" : "继续完成下一节课程", "evidence", "本期答对 " + correct + "/" + answered + " 题；" + (topics.isEmpty() ? "历史题目尚无有效的章节映射，暂不推断薄弱知识点。" : "可定位章节的知识点正确率均达到80%。"), "action", topics.isEmpty() ? "结合测验解析核对错题，再选择需要复习的章节。" : "按推荐路径继续学习。"));
        if (answered == 0) suggestions.add(Map.of("title", "继续完成一次测验后生成分析", "evidence", "本期已提交测验 " + attempts.size() + " 次，可分析逐题记录 0 题。", "action", "先从已学课时完成一次测验。"));
        if (activeDates.size() < Math.ceil(period / 2.0) && !activeDates.isEmpty()) suggestions.add(Map.of("title", "安排下一次学习", "evidence", "近" + period + "天中有" + activeDates.size() + "天产生有效学习时长或提交测验，少于一半日期。", "action", "从我的学习继续一个未完成课时。"));
        var result = new LinkedHashMap<String, Object>();
        result.put("period", period); result.put("startDate", start.toString()); result.put("endDate", end.toString());
        result.put("updatedAt", Instant.now(clock).toString()); result.put("trackingStartedOn", trackingStart.toString());
        result.put("totalSeconds", seconds); result.put("activeDays", activeDates.size());
        result.put("completedLessons", completed); result.put("totalLessons", total); result.put("completionRate", rate(completed, total));
        result.put("quizCount", attempts.size()); result.put("correctAnswers", correct); result.put("answeredQuestions", answered); result.put("accuracy", answered == 0 ? null : rate(correct, answered));
        result.put("invalidAttempts", invalidAttempts); result.put("trend", trend.values()); result.put("courses", courses); result.put("weakTopics", weak); result.put("suggestions", suggestions);
        result.put("mappedTopicCount", topics.size());
        result.put("recentQuiz", recentQuiz);
        return result;
    }

    private static long number(Object value) { return value instanceof Number n ? n.longValue() : 0; }
    private static long rate(long part, long total) { return total == 0 ? 0 : Math.round(part * 100.0 / total); }
}
