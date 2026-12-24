package com.learning.platform.service;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import java.time.*;
import java.util.*;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;

class StudentLearningDashboardServiceTest {
    JdbcTemplate jdbc;
    StudentLearningDashboardService dashboard;
    ObjectMapper json = new ObjectMapper();
    @BeforeEach void setup() {
        var source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(source);
        for (String ddl : List.of(
            "create table users(id bigint primary key,created_at timestamp)",
            "create table resources(id bigint primary key,title varchar(180),subject varchar(60),status int,review_status varchar(20),lifecycle_status varchar(20))",
            "create table courses(id bigint primary key,legacy_resource_id bigint)",
            "create table course_chapters(id bigint primary key,course_id bigint,status varchar(20))",
            "create table course_lessons(id bigint primary key,chapter_id bigint,title varchar(180),status varchar(20),lesson_type varchar(20))",
            "create table lesson_progress(user_id bigint,lesson_id bigint,progress_percent int,completed int)",
            "create table learning_activity_daily(user_id bigint,lesson_id bigint,activity_date date,active_seconds bigint)",
            "create table learning_activity_metadata(track_key varchar(64),started_at timestamp)",
            "create table ai_practice_sessions(id bigint,user_id bigint,course_id bigint,lesson_id bigint,practice_scope varchar(20),questions_json text,answers_json text,submitted_at timestamp)"
        )) jdbc.execute(ddl);
        jdbc.update("insert into users values(7,'2026-10-01 00:00:00'),(8,'2026-10-01 00:00:00'),(9,'2026-12-21 09:00:00')");
        jdbc.update("insert into resources values(1,'Java 课程','Java',1,'approved','active')");
        jdbc.update("insert into courses values(10,1)");
        jdbc.update("insert into course_chapters values(100,10,'published')");
        jdbc.update("insert into course_lessons values(11,100,'视频讲解','published','video'),(12,100,'图文课时','published','article')");
        jdbc.update("insert into learning_activity_metadata values('lesson-activity-v1','2026-12-01 00:00:00')");
        var reports = new StudentLearningReportService(jdbc,json,Clock.fixed(Instant.parse("2026-12-21T10:00:00Z"),ZoneId.of("Asia/Shanghai")));
        dashboard = new StudentLearningDashboardService(jdbc,reports);
    }

    @Test void separatesVideoFromReadingAndComparesEqualPeriodsWithoutLeakingAnotherAccount() throws Exception {
        jdbc.update("insert into learning_activity_daily values(7,11,'2026-12-20',600),(7,11,'2026-12-21',300),(7,12,'2026-12-21',300),(7,11,'2026-12-14',120),(8,11,'2026-12-21',99999)");
        attempt(1,7,"2026-12-21 12:00:00",List.of(0,1));
        attempt(2,7,"2026-12-14 12:00:00",List.of(0,0));
        attempt(3,8,"2026-12-21 12:00:00",List.of(0,0));
        var data = dashboard.dashboard(7,7);
        var current=map(data.get("current"));
        var previous=map(data.get("previous"));
        var values=map(current.get("values"));
        assertEquals("2026-12-15",current.get("startDate"));
        assertEquals("2026-12-08",previous.get("startDate"));
        assertEquals("2026-12-14",previous.get("endDate"));
        assertEquals(20.0,values.get("studyMinutes"));
        assertEquals(15.0,values.get("videoMinutes"));
        assertEquals(1L,values.get("viewedLessons")); // One video watched on two days counts once; reading is separate.
        assertEquals(1,values.get("quizCount"));
        assertEquals(50.0,values.get("averageScore"));
        assertEquals(50L,values.get("accuracy"));
        var trend=maps(current.get("trend"));
        assertEquals(1L,trend.get(5).get("viewedLessons"));
        assertEquals(1L,trend.get(6).get("viewedLessons"));
        assertEquals(2.0,map(previous.get("values")).get("studyMinutes"));
        assertTrue(maps(data.get("metrics")).stream().allMatch(metric -> Boolean.TRUE.equals(metric.get("comparisonAvailable"))));
    }

    @Test void newAccountDoesNotInventPreRegistrationHistoryOrGrowthFromAnUnknownBaseline() {
        var data=dashboard.dashboard(9,7);
        var current=map(data.get("current"));
        assertEquals(1,current.get("observedDays"));
        assertEquals(0.0,map(current.get("values")).get("studyMinutes"));
        assertNull(maps(current.get("trend")).get(0).get("studyMinutes"));
        assertEquals(0.0,maps(current.get("trend")).get(6).get("studyMinutes"));
        assertNull(map(map(data.get("previous")).get("values")).get("studyMinutes"));
        assertTrue(maps(data.get("metrics")).stream().noneMatch(metric -> Boolean.TRUE.equals(metric.get("comparisonAvailable"))));
    }

    @Test void collectorGapsStayMissingAndInvalidPeriodsAreRejected() {
        jdbc.update("update learning_activity_metadata set started_at='2026-12-19 00:00:00'");
        var data=dashboard.dashboard(7,7);
        var trend=maps(map(data.get("current")).get("trend"));
        assertNull(trend.get(0).get("videoMinutes"));
        assertEquals(0.0,trend.get(6).get("videoMinutes"));
        assertNull(map(map(data.get("current")).get("values")).get("averageScore"));
        assertEquals(400,assertThrows(BusinessException.class,()->dashboard.dashboard(7,14)).getCode());
    }

    @Test void aRealZeroScoreRemainsZero() throws Exception {
        attempt(1,7,"2026-12-21 12:00:00",List.of(1,1));
        var values=map(map(dashboard.dashboard(7,7).get("current")).get("values"));
        assertEquals(0.0,values.get("averageScore"));
        assertEquals(0L,values.get("accuracy"));
    }

    private void attempt(long id,long user,String date,List<Integer> answers) throws Exception {
        String questions=json.writeValueAsString(List.of(Map.of("answer",0,"sourceLessonId",12),Map.of("answer",0,"sourceLessonId",12)));
        jdbc.update("insert into ai_practice_sessions values(?,?,1,12,'lesson',?,?,?)",id,user,questions,json.writeValueAsString(answers),date);
    }
    @SuppressWarnings("unchecked") private static Map<String,Object> map(Object value) {return (Map<String,Object>)value;}
    @SuppressWarnings("unchecked") private static List<Map<String,Object>> maps(Object value) {return new ArrayList<>((Collection<Map<String,Object>>)value);}
}
