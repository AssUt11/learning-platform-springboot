package com.learning.platform.service;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import java.time.*;
import java.util.*;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;

class StudentLearningReportServiceTest {
    JdbcTemplate jdbc;
    StudentLearningReportService reports;
    GuidedLearningRouteService routes;
    ObjectMapper json = new ObjectMapper();

    @BeforeEach void setup() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(source);
        for (String ddl : List.of(
            "create table resources(id bigint primary key,title varchar(180),subject varchar(60),status int,review_status varchar(20),lifecycle_status varchar(20))",
            "create table courses(id bigint primary key,legacy_resource_id bigint)",
            "create table course_learning_stages(resource_id bigint,stage_code varchar(20))",
            "create table course_chapters(id bigint primary key,course_id bigint,status varchar(20),sort_order int)",
            "create table course_lessons(id bigint primary key,chapter_id bigint,title varchar(180),status varchar(20),sort_order int)",
            "create table lesson_progress(user_id bigint,lesson_id bigint,progress_percent int,completed int)",
            "create table learning_activity_daily(user_id bigint,lesson_id bigint,activity_date date,active_seconds bigint)",
            "create table learning_activity_metadata(track_key varchar(64),started_at timestamp)",
            "create table ai_practice_sessions(id bigint,user_id bigint,course_id bigint,lesson_id bigint,practice_scope varchar(20),questions_json text,answers_json text,submitted_at timestamp)"
        )) jdbc.execute(ddl);
        jdbc.update("insert into resources values(1,'Java 语法入门','Java',1,'approved','active'),(2,'面向对象程序java','Java',1,'approved','active'),(3,'未审核Java项目','Java',0,'pending','active')");
        jdbc.update("insert into courses values(10,1),(20,2),(30,3)");
        jdbc.update("insert into course_chapters values(100,10,'published',1),(200,20,'published',1),(300,30,'draft',1)");
        jdbc.update("insert into course_lessons values(11,100,'Java基础','published',1),(12,100,'异常处理','published',2),(21,200,'封装与继承','published',1),(31,300,'未发布课时','draft',1)");
        jdbc.update("insert into learning_activity_metadata values('lesson-activity-v1','2026-12-01 00:00:00')");
        reports = new StudentLearningReportService(jdbc, json, Clock.fixed(Instant.parse("2026-12-04T10:00:00Z"), ZoneId.of("Asia/Shanghai")));
        routes = new GuidedLearningRouteService(jdbc);
    }

    @Test void firstRunDistinguishesMissingHistoryAndMeasuredZero() {
        var result = reports.report(7, 7);
        var trend = maps(result.get("trend"));
        assertEquals(7, trend.size());
        assertNull(trend.get(0).get("seconds"));
        assertEquals(0L, trend.get(6).get("seconds"));
        assertNull(result.get("accuracy"));
        assertNull(result.get("averageScore"));
        assertEquals(0, result.get("validQuizCount"));
        var quality = (Map<?,?>) result.get("learningQuality");
        assertEquals(0, quality.get("assessmentCount"));
        assertNull(maps(quality.get("dimensions")).get(0).get("value"));
        assertEquals(0L, result.get("totalSeconds"));
        assertTrue(maps(result.get("suggestions")).get(0).get("title").toString().contains("完成一次测验"));
        assertThrows(BusinessException.class, () -> reports.report(7, 14));
    }

    @Test void reportUpdatesFromRealRowsAndUsesQuestionWeightedAccuracy() throws Exception {
        jdbc.update("insert into learning_activity_daily values(7,11,'2026-12-04',600),(8,11,'2026-12-04',99999),(7,11,'2026-11-10',120)");
        jdbc.update("insert into lesson_progress values(7,11,100,1),(7,12,50,0),(8,21,100,1)");
        attempt(1,7,1,12,"lesson",List.of(question(12,0),question(12,1)),List.of(0,0),"2026-12-04 12:00:00");
        attempt(2,7,1,12,"course",List.of(question(12,0),question(12,1),question(12,2)),List.of(0,0,2),"2026-12-03 12:00:00");
        attempt(3,8,1,12,"lesson",List.of(question(12,0)),List.of(0),"2026-12-04 12:00:00");
        var result = reports.report(7,7);
        assertEquals(600L,result.get("totalSeconds")); assertEquals(2,result.get("activeDays"));
        assertEquals(1L,result.get("completedLessons")); assertEquals(2L,result.get("totalLessons")); assertEquals(50L,result.get("completionRate"));
        assertEquals(3L,result.get("correctAnswers")); assertEquals(5L,result.get("answeredQuestions")); assertEquals(60L,result.get("accuracy"));
        // Submission scores are 50 and 66; their mean differs from the weighted 60% accuracy.
        assertEquals(58.0, result.get("averageScore"));
        assertEquals(2, result.get("validQuizCount"));
        var daily = maps(result.get("trend")).get(6);
        assertEquals(50L, daily.get("accuracy"));
        assertEquals(50.0, daily.get("score"));
        assertEquals(600L, ((Number) maps(result.get("timeBySubject")).get(0).get("seconds")).longValue());
        var quality = (Map<?,?>) result.get("learningQuality");
        assertEquals(5, quality.get("questionCount"));
        assertNull(maps(quality.get("dimensions")).stream().filter(d -> d.get("key").equals("scoreStability")).findFirst().orElseThrow().get("value"));
        var weak = maps(result.get("weakTopics")).get(0);
        assertEquals(12L,((Number)weak.get("lessonId")).longValue()); assertEquals(2,weak.get("attempts"));
        assertTrue(maps(result.get("suggestions")).get(0).get("evidence").toString().contains("3/5"));
        assertEquals(720L,reports.report(7,30).get("totalSeconds"));
        jdbc.update("update lesson_progress set progress_percent=100,completed=1 where user_id=7 and lesson_id=12");
        assertEquals(100L,reports.report(7,7).get("completionRate"));
    }

    @Test void weakTopicsUseLastTwoRelatedAttemptsAndDoNotCrossCourseBoundaries() throws Exception {
        attempt(1,7,1,12,"lesson",List.of(question(12,0)),List.of(0),"2026-12-01 12:00:00");
        attempt(2,7,1,12,"course",List.of(question(12,0)),List.of(1),"2026-12-02 12:00:00");
        attempt(3,7,1,12,"course",List.of(question(12,0),question(21,0)),List.of(1,1),"2026-12-03 12:00:00");
        var weak = maps(reports.report(7,7).get("weakTopics"));
        assertEquals(1,weak.size()); assertEquals(0L,weak.get(0).get("correct")); assertEquals(2L,weak.get(0).get("answered"));
    }

    @Test void latestSubmittedQuizIsVisibleImmediatelyAndRespectsOwnershipAndPeriod() throws Exception {
        attempt(1,7,1,12,"lesson",List.of(question(12,0),question(12,0),question(12,0)),List.of(0,1,0),"2026-12-03 12:00:00");
        attempt(2,8,1,12,"lesson",List.of(question(12,0)),List.of(0),"2026-12-04 12:00:00");
        var first = (Map<?,?>) reports.report(7,7).get("recentQuiz");
        assertEquals(66L,first.get("score")); assertEquals("异常处理",first.get("lessonTitle"));
        attempt(3,7,1,12,"reinforcement",List.of(question(12,0)),List.of(0),"2026-12-04 12:00:00");
        var fresh = (Map<?,?>) reports.report(7,7).get("recentQuiz");
        assertEquals(100L,fresh.get("score")); assertEquals("reinforcement",fresh.get("scope"));
        assertNull(reports.report(99,7).get("recentQuiz"));
    }

    @Test void malformedHistoricalQuizDoesNotBecomeZeroAccuracy() {
        jdbc.update("insert into ai_practice_sessions values(1,7,1,11,'course','broken','[]','2026-12-04 10:00:00')");
        var result=reports.report(7,7);
        assertNull(result.get("accuracy")); assertEquals(1L,result.get("invalidAttempts")); assertTrue(maps(result.get("weakTopics")).isEmpty());
    }

    @Test void downloadedReportIncludesOwnedEvidenceChartsAndMissingIndicators() throws Exception {
        jdbc.update("insert into learning_activity_daily values(7,11,'2026-12-04',600),(8,11,'2026-12-04',99999)");
        jdbc.update("insert into lesson_progress values(7,11,100,1)");
        attempt(1,7,1,12,"lesson",List.of(question(12,0),question(12,0)),List.of(0,1),"2026-12-04 12:00:00");
        var exporter = new StudentLearningReportExportService(new com.learning.platform.monitoring.MonitoringWordReport());
        byte[] content = exporter.export(Map.of("id",7,"name","报告验收学生"), reports.report(7,7));
        try (var document = new org.apache.poi.xwpf.usermodel.XWPFDocument(new java.io.ByteArrayInputStream(content));
             var text = new org.apache.poi.xwpf.extractor.XWPFWordExtractor(document)) {
            assertEquals(6, document.getAllPictures().size());
            assertTrue(text.getText().contains("报告验收学生"));
            assertTrue(text.getText().contains("课时完成率"));
            assertTrue(text.getText().contains("有效测验 1 次"));
            assertTrue(text.getText().contains("答对 1 / 2 题"));
            assertTrue(text.getText().contains("累计完成"));
            assertFalse(text.getText().contains("异常处理"));
            assertFalse(text.getText().contains("待巩固"));
            assertFalse(text.getText().contains("学习安排"));
            assertFalse(text.getText().contains("AI 负责解释"));
            assertFalse(text.getText().contains("99999"));
        }
    }

    @Test void publishingNewCourseAddsMatchingPathBranchAndCompletionAdvancesNextLesson() {
        var path=routes.route(7,"Java");
        assertEquals(2,maps(path.get("nodes")).size());
        assertEquals(11L,((Map<?,?>)path.get("nextAction")).get("lessonId"));
        jdbc.update("insert into lesson_progress values(7,11,100,1),(7,12,100,1)");
        assertEquals(21L,((Map<?,?>)routes.route(7,"Java").get("nextAction")).get("lessonId"));
        jdbc.update("insert into resources values(4,'Java 接口新课','Java',0,'pending','active'),(5,'Python 新课','Python',1,'approved','active')");
        jdbc.update("insert into courses values(40,4),(50,5)"); jdbc.update("insert into course_chapters values(400,40,'draft',1),(500,50,'published',1)"); jdbc.update("insert into course_lessons values(41,400,'接口实战','draft',1),(51,500,'Python基础','published',1)");
        assertTrue(routes.additions("Java",path).isEmpty());
        jdbc.update("update resources set status=1,review_status='approved' where id=4"); jdbc.update("update course_chapters set status='published' where id=400"); jdbc.update("update course_lessons set status='published' where id=41");
        var additions=routes.additions("Java",path);
        assertEquals(1,additions.size()); assertEquals(4L,additions.get(0).get("id"));
        jdbc.update("update resources set status=0 where id=4"); assertTrue(routes.additions("Java",path).isEmpty());
    }

    void attempt(long id,long user,long course,long lesson,String scope,List<Map<String,Object>> questions,List<Integer> answers,String date) throws Exception {
        jdbc.update("insert into ai_practice_sessions values(?,?,?,?,?,?,?,?)",id,user,course,lesson,scope,json.writeValueAsString(questions),json.writeValueAsString(answers),date);
    }
    Map<String,Object> question(long lesson,int answer) { return Map.of("sourceLessonId",lesson,"answer",answer); }
    @SuppressWarnings("unchecked") List<Map<String,Object>> maps(Object value) { return new ArrayList<>((Collection<Map<String,Object>>)value); }
}
