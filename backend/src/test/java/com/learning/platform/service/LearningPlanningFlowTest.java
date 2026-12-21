package com.learning.platform.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.ai.application.AiUserRateLimiter;
import com.learning.platform.ai.application.LearningAgentAiService;
import com.learning.platform.ai.context.Neo4jLearningContextService;
import com.learning.platform.ai.domain.LearningAgentResult;
import com.learning.platform.common.PageResult;
import com.learning.platform.exception.BusinessException;
import com.learning.platform.pattern.RecommendationContext;
import java.util.*;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class LearningPlanningFlowTest {
    private final CatalogService catalog = mock(CatalogService.class);
    private final LearningAgentAiService ai = mock(LearningAgentAiService.class);
    private final AiUserRateLimiter limiter = mock(AiUserRateLimiter.class);
    private final AdaptiveLearningService feedback = mock(AdaptiveLearningService.class);
    private LearningPlanningService planner;
    private StudentLearningPathService paths;
    private JdbcTemplate jdbc;

    @BeforeEach void setup() {
        var db = new JdbcDataSource();
        db.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(db);
        jdbc.execute("create table student_learning_profiles(user_id bigint primary key,answers_json text,status varchar(20) default 'draft',active_path_id varchar(64),version int default 1)");
        jdbc.execute("create table learning_plan_previews(preview_id varchar(64) primary key,user_id bigint,profile_version int,result_json text,created_at timestamp default current_timestamp)");
        jdbc.execute("create table student_learning_paths(id bigint auto_increment primary key,path_id varchar(64) unique,user_id bigint,snapshot_json text,neo4j_synced int default 0)");
        jdbc.execute("create table student_preferences(id bigint auto_increment primary key,student_id bigint,subject varchar(60))");
        var mapper = new ObjectMapper();
        paths = new StudentLearningPathService(jdbc, mapper, mock(Neo4jLearningContextService.class), feedback);
        when(feedback.enrich(anyLong(), anyMap())).thenAnswer(call -> call.getArgument(1));
        when(limiter.tryAcquire(7L)).thenReturn(true);
        planner = new LearningPlanningService(jdbc, mapper, catalog, ai, paths, feedback, limiter);
        courses("Java", List.of(course(1, "Java", "Java 语法入门"), course(2, "前端开发", "JavaScript 与 DOM")));
        courses("Python", List.of(course(3, "Python", "Python 语法"), course(4, "Python", "Python 数据处理与可视化"), course(5, "Python", "Python 自动化脚本")));
        courses("数据库", List.of(course(6, "数据库", "SQL 查询与索引基础")));
        courses("微服务", List.of(course(7, "微服务", "微服务入门")));
    }

    @Test void newStudentCanAdoptAndSwitchWithoutLosingAnOlderRouteOrExposingOtherStudentsData() {
        assertEquals(true, planner.profile(7).get("needsPlanning"));
        var java = planner.adoptClassic(7, "java-backend");
        assertEquals(1, ((List<?>) java.get("nodes")).size());
        assertFalse(planner.profile(7).containsKey("preview"));
        planner.save(7, Map.of("subject", "Python"));
        assertEquals("Python", planner.studyIntent(7).get("subject"));
        assertEquals("Java", ((Map<?, ?>) ((Map<?, ?>) planner.current(7).get("profile")).get("answers")).get("subject"));
        var python = planner.adoptClassic(7, "python-data");
        assertEquals(python.get("pathId"), planner.profile(7).get("activePathId"));
        var restored = planner.activate(7, (String) java.get("pathId"));
        assertEquals(java.get("pathId"), ((Map<?, ?>) restored.get("path")).get("pathId"));
        assertEquals(java.get("pathId"), paths.activeOrLatest(7).get("pathId"));
        assertEquals(python.get("pathId"), paths.latest(7).get("pathId"));
        assertEquals("后端开发", planner.studyIntent(7).get("purpose"));
        assertEquals("Java", jdbc.queryForObject("select subject from student_preferences where student_id=7", String.class));
        assertEquals(2, planner.history(7).size());
        assertTrue(planner.history(8).isEmpty());
        assertEquals(404, assertThrows(BusinessException.class, () -> planner.activate(8, (String) java.get("pathId"))).getCode());
        verifyNoInteractions(ai);
    }

    @Test void changingPythonPurposeUsesDifferentGroundedCoursesInPreviewAndRetainsThePreviousPlan() {
        var choices = new ArrayList<List<Object>>();
        when(ai.execute(eq("path"), any(), anyString())).thenAnswer(call -> {
            RecommendationContext context = call.getArgument(1);
            choices.add(context.getResources().stream().map(row -> row.get("id")).toList());
            var path = Map.<String, Object>of("title", context.getStudyIntent().get("purpose"),
                "nodes", List.of(Map.of("id", "step-1", "courseId", 3L)));
            return new LearningAgentResult(call.getArgument(2), "学习路线", List.of(), List.of(), false, path);
        });
        for (String purpose : List.of("数据分析", "后端开发", "自动化脚本")) {
            var draft = planner.save(7, Map.of("subject","Python","purpose",purpose,"background","none",
                "goal","project","targetStage","auto","dailyMinutes",30));
            var preview = planner.preview(Map.of("id", 7L, "name", "学生"), (Integer) draft.get("version"));
            var plan = planner.adopt(7, (String) preview.get("previewId"));
            assertEquals(purpose, ((Map<?, ?>) plan.get("studyIntent")).get("purpose"));
        }
        assertEquals(List.of(List.of(3, 4), List.of(3, 6, 7), List.of(3, 5)), choices);
        assertEquals(3, planner.history(7).size());
    }

    private Map<String, Object> course(int id, String subject, String title) {
        return Map.of("id", id, "subject", subject, "title", title, "learningStage", "foundation");
    }

    private void courses(String keyword, List<Map<String, Object>> rows) {
        when(catalog.courses(7L, keyword, null, null, null, null, 1, 50)).thenReturn(new PageResult<>(rows, rows.size(), 1, 50));
    }
}
