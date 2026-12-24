package com.learning.platform.ai.practice;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Reinforcement is bound to one owned, submitted lesson quiz, never to unrelated course mistakes. */
@Service
public class ReinforcementEvidenceService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    public ReinforcementEvidenceService(JdbcTemplate jdbc, ObjectMapper mapper) { this.jdbc = jdbc; this.mapper = mapper; }

    public Map<String, Object> state(long userId, long courseId, long lessonId) {
        var rows = jdbc.queryForList("select quiz_id,questions_json,answers_json,submitted_at from ai_practice_sessions where user_id=? and course_id=? and lesson_id=? and practice_scope='lesson' and submitted_at is not null order by id desc limit 1",
            userId, courseId, lessonId);
        if (rows.isEmpty()) return new LinkedHashMap<>(Map.of("eligible", false, "reason", "先完成本节测验", "remainingCount", 0, "knowledgePoints", List.of()));
        var source = rows.get(0);
        return evaluate(source, jdbc.queryForList("""
            select questions_json,answers_json,submitted_at from ai_practice_sessions
            where user_id=? and course_id=? and lesson_id=? and practice_scope='reinforcement'
              and source_quiz_id=? and submitted_at is not null order by submitted_at desc,id desc
            """, userId, courseId, lessonId, source.get("quiz_id")));
    }

    public record Feedback(int score, Object submittedAt) {}

    /** Fetch the learner's submitted corrections once per path or graph, not twice per tested lesson. */
    public Map<String, Feedback> feedback(long userId) {
        var groups = new LinkedHashMap<String, List<Map<String, Object>>>();
        for (var row : jdbc.queryForList("""
            select s.quiz_id,s.questions_json sourceQuestions,s.answers_json sourceAnswers,s.submitted_at sourceSubmittedAt,
                   f.questions_json,f.answers_json,f.submitted_at
            from ai_practice_sessions f join ai_practice_sessions s on s.quiz_id=f.source_quiz_id
              and f.user_id=s.user_id and f.course_id=s.course_id and f.lesson_id=s.lesson_id
            where f.user_id=? and f.practice_scope='reinforcement' and s.practice_scope='lesson'
              and s.submitted_at is not null and f.submitted_at is not null
            order by f.submitted_at desc,f.id desc
            """, userId)) {
            groups.computeIfAbsent(String.valueOf(row.get("quiz_id")), key -> new ArrayList<>()).add(row);
        }
        var result = new HashMap<String, Feedback>();
        groups.forEach((id, rows) -> {
            var first = rows.get(0);
            var source = new HashMap<String, Object>();
            source.put("quiz_id", id);
            source.put("questions_json", first.get("sourceQuestions"));
            source.put("answers_json", first.get("sourceAnswers"));
            source.put("submitted_at", first.get("sourceSubmittedAt"));
            try {
                var state = evaluate(source, rows);
                result.put(id, new Feedback((Integer) state.get("effectiveScore"), state.get("feedbackUpdatedAt")));
            } catch (BusinessException invalidHistory) { /* Keep the recorded score for incomplete legacy quizzes. */ }
        });
        return result;
    }

    private Map<String, Object> evaluate(Map<String, Object> source, List<Map<String, Object>> followups) {
        var questions = questions(source.get("questions_json"));
        var answers = answers(source.get("answers_json"));
        if (questions.isEmpty() || questions.size() != answers.size() || !(source.get("quiz_id") instanceof String sourceId)
            || sourceId.isBlank()) throw new BusinessException(409, "本次测验记录不完整，请重新完成本节测验。");
        Map<Integer, Boolean> reviewed = new HashMap<>();
        Object feedbackUpdatedAt = source.get("submitted_at");
        boolean hasFeedback = false;
        for (var followup : followups) {
            try {
                var items = questions(followup.get("questions_json"));
                var selected = answers(followup.get("answers_json"));
                if (items.size() != 1 || selected.size() != 1) continue;
                var item = items.get(0);
                if (!(item.get("sourceQuestionIndex") instanceof Integer slot) || slot < 0 || slot >= questions.size()
                    || !sourceId.equals(item.getOrDefault("sourceQuizId", sourceId))
                    || answers.get(slot).equals(questions.get(slot).get("answer"))) continue;
                if (!hasFeedback) { feedbackUpdatedAt = followup.get("submitted_at"); hasFeedback = true; }
                reviewed.putIfAbsent(slot, selected.get(0).equals(item.get("answer")));
            } catch (BusinessException invalidHistory) { /* Discard malformed feedback, not the original assessment. */ }
        }
        var pending = new ArrayList<Map<String, Object>>();
        int mastered = 0;
        for (int index = 0; index < questions.size(); index++) {
            var question = questions.get(index);
            boolean correct = answers.get(index).equals(question.get("answer"));
            if (correct || Boolean.TRUE.equals(reviewed.get(index))) { mastered++; continue; }
            var item = new LinkedHashMap<String, Object>();
            item.put("index", index); item.put("question", question); item.put("knowledgePoints", topics(question));
            pending.add(item);
        }
        var result = new LinkedHashMap<String, Object>();
        result.put("eligible", !pending.isEmpty()); result.put("sourceQuizId", sourceId);
        result.put("remainingCount", pending.size()); result.put("effectiveScore", mastered * 100 / questions.size());
        result.put("knowledgePoints", pending.stream().flatMap(item -> ((List<?>) item.get("knowledgePoints")).stream()).distinct().toList());
        result.put("reason", pending.isEmpty() ? "本次无待强化知识点" : "仅根据本节测验尚未巩固的错题出题。");
        result.put("targets", pending);
        result.put("feedbackUpdatedAt", feedbackUpdatedAt);
        return result;
    }

    public static List<String> topics(Map<String, Object> question) {
        if (question.get("knowledgePoints") instanceof List<?> topics && !topics.isEmpty()) {
            var names = topics.stream().filter(String.class::isInstance).map(String.class::cast)
                .map(String::strip).filter(value -> !value.isBlank()).distinct().toList();
            if (!names.isEmpty()) return names;
        }
        if (question.get("knowledgePoint") instanceof String value && !value.isBlank()) return List.of(value);
        return List.of(Objects.toString(question.get("sourceLessonTitle"), "本节错题知识点"));
    }

    public Map<String, Object> publicState(Map<String, Object> state) {
        var safe = new LinkedHashMap<>(state); safe.remove("targets"); return safe;
    }

    private List<Map<String, Object>> questions(Object value) {
        try {
            var items = mapper.readValue(String.valueOf(value), new TypeReference<List<Map<String, Object>>>() {});
            if (items == null || items.stream().anyMatch(item -> item == null || !validChoice(item.get("answer"))))
                throw new IllegalArgumentException();
            return items;
        }
        catch (Exception error) { throw new BusinessException(409, "测验题目记录无法读取。"); }
    }
    private List<Integer> answers(Object value) {
        try {
            var values = mapper.readValue(String.valueOf(value), new TypeReference<List<Object>>() {});
            if (values == null || !values.stream().allMatch(ReinforcementEvidenceService::validChoice))
                throw new IllegalArgumentException();
            return values.stream().map(Integer.class::cast).toList();
        }
        catch (Exception error) { throw new BusinessException(409, "测验作答记录无法读取。"); }
    }

    private static boolean validChoice(Object value) { return value instanceof Integer index && index >= 0 && index < 4; }
}
