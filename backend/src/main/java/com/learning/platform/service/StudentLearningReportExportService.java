package com.learning.platform.service;

import com.learning.platform.monitoring.MonitoringWordReport;
import java.nio.file.*;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class StudentLearningReportExportService {
    private final MonitoringWordReport writer;

    public StudentLearningReportExportService(MonitoringWordReport writer) { this.writer = writer; }

    @SuppressWarnings("unchecked")
    public byte[] export(Map<String,Object> student, Map<String,Object> data) throws Exception {
        var report = new LinkedHashMap<String,Object>(data);
        var courses = ((List<Map<String,Object>>) data.get("courses")).stream().map(course -> {
            var item = new LinkedHashMap<String,Object>(course);
            item.put("progressPercent", course.get("completionRate")); item.put("source", "platform");
            return item;
        }).toList();
        var trend = ((Collection<Map<String,Object>>) data.get("trend")).stream().map(day -> {
            var item = new LinkedHashMap<String,Object>(day);
            item.put("minutes", day.get("seconds") instanceof Number n ? n.doubleValue() / 60 : null);
            return item;
        }).toList();
        var metrics = new LinkedHashMap<String,Object>();
        metrics.put("courseCount", courses.size());
        metrics.put("completedCourses", courses.stream().filter(c -> ((Number)c.get("progressPercent")).longValue() == 100).count());
        metrics.put("averageProgress", courses.stream().mapToDouble(c -> ((Number)c.get("progressPercent")).doubleValue()).average().orElse(0)); metrics.put("activeDays", data.get("activeDays"));
        metrics.put("studyMinutes", ((Number)data.get("totalSeconds")).doubleValue()/60);
        metrics.put("assessmentCount", data.get("validQuizCount")); metrics.put("averageScore", data.get("averageScore"));
        metrics.put("lessonCompletionRate", data.get("completionRate")); metrics.put("questionAccuracy", data.get("accuracy"));
        report.put("metrics", metrics); report.put("courses", courses); report.put("trend", trend);
        report.put("summary", data.get("diagnosis"));
        report.put("plan", ((List<Map<String,Object>>)data.get("suggestions")).stream().map(s -> s.get("title") + "：" + s.get("action")).collect(Collectors.joining("\n")));
        report.put("weakTopics", ((List<Map<String,Object>>) data.get("weakTopics")).stream().map(topic -> {
            var item = new LinkedHashMap<>(topic); item.put("title", topic.get("lessonTitle"));
            item.put("reason", "依据本期最近两次相关测验。"); return item;
        }).toList());
        report.put("dataNotes", List.of("学习时长与测验按所选周期统计，课时完成率为累计快照。", "时长只计有效学习活动；启用采集前的日期留空。", "六维评价的公式及样本量见指标表；数据不足的维度留空，不计算综合总分。", "有效成绩采用提交时的整数百分制成绩。平均分按测验求平均，答题正确率按题数加权，两者口径不同。", "本报告由真实记录和统计规则生成；AI 深度分析可从学情分析页面另行发起。"));
        var task = new LinkedHashMap<String,Object>();
        task.put("studentName", student.getOrDefault("name", "学生")); task.put("sequence", 0);
        task.put("startDate", data.get("startDate")); task.put("endDate", data.get("endDate"));
        task.put("source", "platform"); task.put("analysisMode", "statistics");
        Path file = Files.createTempFile("learning-report-", ".docx");
        try { writer.write(task, report, file); return Files.readAllBytes(file); }
        finally { Files.deleteIfExists(file); }
    }
}
