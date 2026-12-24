package com.learning.platform.service;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** A small, immediately usable catalogue route, including when no AI plan has been adopted. */
@Service
public class GuidedLearningRouteService {
    private final JdbcTemplate jdbc;
    public GuidedLearningRouteService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public Map<String, Object> route(long userId, String subject) {
        var candidates = candidates(subject);
        if (candidates.isEmpty()) return Map.of("available", false);
        var chosen = new ArrayList<Map<String, Object>>();
        // These are catalogue title patterns, never synthetic courses or hardcoded database IDs.
        if (subject.equalsIgnoreCase("Java") || subject.contains("Java 后端")) {
            for (String keyword : List.of("语法入门", "面向对象程序", "集合", "项目")) {
                candidates.stream().filter(c -> String.valueOf(c.get("title")).contains(keyword) && !chosen.contains(c)).findFirst().ifPresent(chosen::add);
            }
        }
        if (chosen.isEmpty()) chosen.addAll(candidates.stream().limit(4).toList());
        var nodes = new ArrayList<Map<String, Object>>();
        var edges = new ArrayList<Map<String, Object>>();
        Map<String, Object> next = null;
        for (var course : chosen) {
            long id = ((Number) course.get("id")).longValue();
            var lessons = jdbc.queryForList("""
                select l.id lessonId,l.title,coalesce(p.completed,0) completed,coalesce(p.progress_percent,0) progress
                from course_lessons l join course_chapters ch on ch.id=l.chapter_id
                join courses c on c.id=ch.course_id left join lesson_progress p on p.lesson_id=l.id and p.user_id=?
                where c.legacy_resource_id=? and ch.status='published' and l.status='published'
                order by ch.sort_order,ch.id,l.sort_order,l.id
                """, userId, id);
            if (lessons.isEmpty()) continue;
            int progress = (int) lessons.stream().mapToInt(l -> ((Number) l.get("progress")).intValue()).average().orElse(0);
            var pending = lessons.stream().filter(l -> ((Number) l.get("completed")).intValue() == 0).findFirst();
            var node = new LinkedHashMap<String, Object>();
            node.put("id", "catalog-course-" + id); node.put("courseId", id); node.put("title", course.get("title"));
            node.put("stage", course.get("stage")); node.put("progressPercent", pending.isEmpty() ? 100 : progress);
            node.put("learningState", pending.isEmpty() ? "学习已完成" : progress > 0 ? "继续学习" : "待学习");
            node.put("nextLessonId", pending.orElse(lessons.get(0)).get("lessonId"));
            node.put("recommendationReason", "你选择了" + subject + "方向，按基础、核心概念和实践逐步学习。");
            if (!nodes.isEmpty()) edges.add(Map.of("source", nodes.get(nodes.size()-1).get("id"), "target", node.get("id"), "relation", "suggested_order"));
            nodes.add(node);
            if (next == null && pending.isPresent()) {
                next = new LinkedHashMap<>(node); next.put("nodeId", node.get("id"));
                next.put("lessonId", node.get("nextLessonId")); next.put("lessonTitle", pending.get().get("title"));
                next.put("reason", "继续「" + course.get("title") + "」的未完成课时。");
            }
        }
        var route = new LinkedHashMap<String, Object>();
        route.put("available", !nodes.isEmpty()); route.put("source", "catalog"); route.put("title", subject + "学习路线");
        route.put("summary", "根据你选择的" + subject + "方向，从平台已发布课程中安排学习顺序。");
        route.put("nodes", nodes); route.put("edges", edges); route.put("nextAction", next);
        return route;
    }

    public List<Map<String, Object>> additions(String subject, Map<String, Object> path) {
        var ids = new HashSet<Long>();
        if (path.get("nodes") instanceof List<?> nodes) for (Object value : nodes) {
            if (value instanceof Map<?, ?> node && node.get("courseId") instanceof Number id) ids.add(id.longValue());
        }
        return candidates(subject).stream().filter(c -> !ids.contains(((Number)c.get("id")).longValue()))
            .sorted((a,b) -> Long.compare(((Number)b.get("id")).longValue(), ((Number)a.get("id")).longValue()))
            .limit(3).map(c -> { var item = new LinkedHashMap<>(c); item.put("reason", "与你选择的" + subject + "方向一致，已通过审核并发布。"); return (Map<String,Object>) item; }).toList();
    }

    private List<Map<String, Object>> candidates(String subject) {
        if (subject == null || subject.isBlank()) return List.of();
        return jdbc.queryForList("""
            select r.id,r.title,coalesce(s.stage_code,'foundation') stage from resources r
            left join course_learning_stages s on s.resource_id=r.id
            where r.status=1 and r.review_status='approved' and r.lifecycle_status='active'
              and (r.subject=? or r.subject=?) and exists(select 1 from courses c
                join course_chapters ch on ch.course_id=c.id and ch.status='published'
                join course_lessons l on l.chapter_id=ch.id and l.status='published' where c.legacy_resource_id=r.id)
            order by case coalesce(s.stage_code,'foundation') when 'foundation' then 0 when 'intermediate' then 1 else 2 end,r.id
            """, subject, subject.contains("Java") ? "Java" : subject);
    }
}
