package com.learning.platform.service;

import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Personal activity only. Heartbeats and seek positions are never treated as video plays. */
@Service
public class StudentLearningDashboardService {
    private final JdbcTemplate jdbc;
    private final StudentLearningReportService reports;

    public StudentLearningDashboardService(JdbcTemplate jdbc, StudentLearningReportService reports) {
        this.jdbc = jdbc; this.reports = reports;
    }

    public Map<String,Object> dashboard(long userId, int days) {
        var report = reports.report(userId, days);
        LocalDate start = LocalDate.parse(report.get("startDate").toString());
        var previousReport = reports.report(userId, days, start.minusDays(1));
        LocalDate trackingStart = LocalDate.parse(report.get("trackingStartedOn").toString());
        var joined = jdbc.query("select created_at from users where id=?", (rs, i) -> rs.getTimestamp(1).toLocalDateTime().toLocalDate(), userId);
        LocalDate observableStart = joined.isEmpty() || joined.get(0).isBefore(trackingStart) ? trackingStart : joined.get(0);
        var videoByDay = new HashMap<String, Map<String,Object>>();
        for (var row : jdbc.queryForList("""
            select a.activity_date date,sum(case when l.lesson_type='video' then a.active_seconds else 0 end) videoSeconds,
              count(distinct case when l.lesson_type='video' then a.lesson_id end) viewedLessons
            from learning_activity_daily a left join course_lessons l on l.id=a.lesson_id
            where a.user_id=? and a.activity_date>=? and a.activity_date<=? and a.active_seconds>0
            group by a.activity_date
            """, userId, previousReport.get("startDate"), report.get("endDate"))) {
            videoByDay.put(row.get("date").toString(), row);
        }
        var current = period(userId, report, observableStart, videoByDay);
        var previous = period(userId, previousReport, observableStart, videoByDay);
        var currentValues = values(current);
        var previousValues = values(previous);
        boolean comparisonAvailable = ((Number)previous.get("observedDays")).intValue() == days;
        var metrics = new ArrayList<Map<String,Object>>();
        String[][] definitions = {
            {"studyMinutes","学习时长","分钟"}, {"videoMinutes","视频观看","分钟"},
            {"viewedLessons","观看课时","节"}, {"quizCount","提交测验","次"},
            {"averageScore","测验均分","分"}, {"accuracy","答题正确率","%"}
        };
        for (var definition : definitions) {
            var metric = new LinkedHashMap<String,Object>();
            String key = definition[0];
            metric.put("key", key); metric.put("label", definition[1]); metric.put("unit", definition[2]);
            metric.put("value", currentValues.get(key)); metric.put("previousValue", previousValues.get(key));
            metric.put("comparisonAvailable", comparisonAvailable && currentValues.get(key) != null && previousValues.get(key) != null);
            metrics.add(metric);
        }
        var result = new LinkedHashMap<String,Object>();
        result.put("period", days); result.put("updatedAt", report.get("updatedAt"));
        result.put("current", current); result.put("previous", previous); result.put("metrics", metrics);
        result.put("report", report);
        result.put("definitions", List.of("有效时长来自前台学习活动，视频拖动位置不计为观看时长。", "观看课时按所选周期去重；每日曲线按当天去重，同一课时跨日可重复。", "测验均分按有效成绩平均，正确率按逐题作答加权。", "上期为紧邻所选周期的同长度日期；采集或注册前的日期留空，比较数据不完整时不计算增长。"));
        return result;
    }

    @SuppressWarnings("unchecked")
    private Map<String,Object> period(long userId, Map<String,Object> report, LocalDate observableStart,
            Map<String,Map<String,Object>> videoByDay) {
        var trend = new ArrayList<Map<String,Object>>();
        long videoSeconds = 0;
        int observedDays = 0;
        for (var raw : (Collection<Map<String,Object>>) report.get("trend")) {
            var day = new LinkedHashMap<String,Object>();
            String date = raw.get("date").toString();
            var activity = videoByDay.get(date);
            boolean observed = !LocalDate.parse(date).isBefore(observableStart) && raw.get("seconds") != null;
            // Existing evidence is usable even when account migration preserved earlier records.
            observed |= number(raw.get("seconds")) > 0 || number(raw.get("quizCount")) > 0;
            if (observed) observedDays++;
            long video = activity == null ? 0 : number(activity.get("videoSeconds"));
            videoSeconds += video;
            day.put("date", date);
            day.put("studyMinutes", observed ? round(number(raw.get("seconds")) / 60.0) : null);
            day.put("videoMinutes", observed ? round(video / 60.0) : null);
            day.put("viewedLessons", observed ? activity == null ? 0L : number(activity.get("viewedLessons")) : null);
            day.put("quizCount", observed ? raw.get("quizCount") : null);
            day.put("averageScore", raw.get("score")); day.put("accuracy", raw.get("accuracy"));
            trend.add(day);
        }
        Long viewed = jdbc.queryForObject("select count(distinct a.lesson_id) from learning_activity_daily a join course_lessons l on l.id=a.lesson_id where a.user_id=? and a.activity_date>=? and a.activity_date<=? and a.active_seconds>0 and l.lesson_type='video'", Long.class, userId, report.get("startDate"), report.get("endDate"));
        var values = new LinkedHashMap<String,Object>();
        values.put("studyMinutes", observedDays == 0 ? null : round(number(report.get("totalSeconds")) / 60.0));
        values.put("videoMinutes", observedDays == 0 ? null : round(videoSeconds / 60.0));
        values.put("viewedLessons", observedDays == 0 ? null : viewed);
        values.put("quizCount", observedDays == 0 ? null : report.get("quizCount"));
        values.put("averageScore", report.get("averageScore")); values.put("accuracy", report.get("accuracy"));
        var result = new LinkedHashMap<String,Object>();
        result.put("startDate", report.get("startDate")); result.put("endDate", report.get("endDate"));
        result.put("observedDays", observedDays); result.put("values", values); result.put("trend", trend);
        return result;
    }

    @SuppressWarnings("unchecked") private static Map<String,Object> values(Map<String,Object> period) { return (Map<String,Object>) period.get("values"); }
    private static long number(Object value) { return value instanceof Number n ? n.longValue() : 0; }
    private static double round(double value) { return Math.round(value * 10) / 10.0; }
}
