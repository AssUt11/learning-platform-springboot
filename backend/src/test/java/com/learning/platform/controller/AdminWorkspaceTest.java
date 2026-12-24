package com.learning.platform.controller;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

import com.learning.platform.exception.BusinessException;
import com.learning.platform.service.CourseContentValidationService;
import com.learning.platform.service.CurrentUserService;
import com.learning.platform.service.TeacherCourseStructureService;
import com.learning.platform.service.TokenService;
import com.learning.platform.vo.CourseContentValidationResult;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;

class AdminWorkspaceTest {
    JdbcTemplate jdbc;
    AdminController controller;
    TeacherCourseStructureService structure;
    CourseContentValidationService validation;
    CourseContentValidationResult complete;

    @BeforeEach void setup() {
        JdbcDataSource source = new JdbcDataSource();
        source.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(source);
        jdbc.execute("create table users(id bigint primary key,name varchar(100),role varchar(20))");
        jdbc.execute("create table resources(id bigint primary key,title varchar(180),subject varchar(80),type varchar(30),level varchar(30),status int,teacher_id bigint,review_status varchar(30),review_feedback varchar(500),reviewed_by bigint,reviewed_at timestamp,created_at timestamp default current_timestamp,updated_at timestamp default current_timestamp,lifecycle_status varchar(30),archived_at timestamp,archive_reason varchar(500))");
        jdbc.execute("create table course_reviews(id bigint primary key,resource_id bigint,student_id bigint,rating int,content varchar(500),updated_at timestamp default current_timestamp)");
        jdbc.execute("create table course_questions(id bigint primary key,resource_id bigint,student_id bigint,content varchar(500),answer_count int,created_at timestamp default current_timestamp)");
        jdbc.execute("create table admin_audit_logs(id bigint auto_increment primary key,admin_id bigint,action_type varchar(50),target_type varchar(30),target_id bigint,detail varchar(500),created_at timestamp default current_timestamp)");
        jdbc.update("insert into users values(1,'管理员','admin'),(2,'陈老师','teacher'),(3,'学生','student')");
        for (int id = 1; id <= 105; id++) {
            jdbc.update("insert into resources(id,title,subject,type,level,status,teacher_id,review_status,lifecycle_status) values(?,?,'Java','video','入门',0,2,'pending','active')", id, "课程" + id);
            jdbc.update("insert into course_reviews(id,resource_id,student_id,rating,content) values(?,1,3,5,?)", id, "评价" + id);
        }
        TokenService tokens = mock(TokenService.class);
        when(tokens.getUser("admin")).thenReturn(Map.of("id", 1L, "role", "admin"));
        when(tokens.getUser("teacher")).thenReturn(Map.of("id", 2L, "role", "teacher"));
        when(tokens.getUser("student")).thenReturn(Map.of("id", 3L, "role", "student"));
        structure = mock(TeacherCourseStructureService.class);
        validation = mock(CourseContentValidationService.class);
        complete = mock(CourseContentValidationResult.class);
        when(complete.isContentComplete()).thenReturn(true);
        when(complete.getReasons()).thenReturn(List.of());
        when(complete.getReasonCodes()).thenReturn(List.of());
        when(validation.requirePublishable(anyLong())).thenReturn(complete);
        when(validation.validatePublic(anyLong())).thenReturn(complete);
        when(validation.validateForPublication(anyLong())).thenReturn(complete);
        AdminController target = new AdminController(jdbc, new CurrentUserService(tokens), structure, validation);
        ProxyFactory proxy = new ProxyFactory(target);
        proxy.addAdvice(new TransactionInterceptor(new DataSourceTransactionManager(source), new AnnotationTransactionAttributeSource()));
        controller = (AdminController) proxy.getProxy();
    }

    @Test void batchPublishesEachSelectedCourseOnceAndAuditsEach() {
        Map<String,Object> result = controller.approveBatch("admin", new AdminController.ReviewBatchRequest(List.of(2L, 1L, 2L)));
        assertEquals(2, result.get("approvedCount"));
        assertEquals(2, jdbc.queryForObject("select count(*) from resources where status=1 and review_status='approved'", Integer.class));
        assertEquals(2, jdbc.queryForObject("select count(*) from admin_audit_logs", Integer.class));
        verify(structure).publishCourseStructure(1);
        verify(structure).publishCourseStructure(2);
    }

    @Test void incompleteSelectionDoesNotPublishAnyCourse() {
        when(validation.requirePublishable(2)).thenThrow(new BusinessException(409, "课程2资料缺失"));
        assertThrows(BusinessException.class, () -> controller.approveBatch("admin", new AdminController.ReviewBatchRequest(List.of(1L, 2L))));
        assertEquals(0, jdbc.queryForObject("select count(*) from resources where status=1", Integer.class));
        assertEquals(0, jdbc.queryForObject("select count(*) from admin_audit_logs", Integer.class));
        verify(structure, never()).publishCourseStructure(anyLong());
    }

    @Test void laterPublicationFailureRollsBackEarlierStatusAndAudit() {
        CourseContentValidationResult incomplete = mock(CourseContentValidationResult.class);
        when(incomplete.getReasons()).thenReturn(List.of("视频无法播放"));
        when(validation.validatePublic(2)).thenReturn(incomplete);
        assertThrows(BusinessException.class, () -> controller.approveBatch("admin", new AdminController.ReviewBatchRequest(List.of(1L, 2L))));
        assertEquals(0, jdbc.queryForObject("select count(*) from resources where status=1", Integer.class));
        assertEquals(0, jdbc.queryForObject("select count(*) from admin_audit_logs", Integer.class));
    }

    @Test void staleOrArchivedSelectionRequiresRefreshingTheQueue() {
        jdbc.update("update resources set review_status='approved' where id=2");
        BusinessException error = assertThrows(BusinessException.class, () -> controller.approveBatch("admin", new AdminController.ReviewBatchRequest(List.of(1L,2L))));
        assertEquals(409, error.getCode());
        verify(structure, never()).publishCourseStructure(anyLong());
    }

    @Test void rejectRequiresSpecificFeedbackAndRecordsIt() {
        assertThrows(BusinessException.class, () -> controller.reviewResource("admin", 1, Map.of("action","reject","feedback"," ")));
        controller.reviewResource("admin", 1, Map.of("action","reject","feedback","请补充章节讲义"));
        assertEquals("rejected", jdbc.queryForObject("select review_status from resources where id=1", String.class));
        assertEquals("请补充章节讲义", jdbc.queryForObject("select review_feedback from resources where id=1", String.class));
    }

    @Test void paginationAndSearchCanReachCoursesAndReviewsBeyondTheFirstHundred() {
        Map<String,Object> courses = controller.resources("admin", "", "pending", 9, 12);
        assertEquals(105L, courses.get("total"));
        assertEquals(9, ((List<?>)courses.get("resources")).size());
        List<?> found = (List<?>) controller.resources("admin", "课程101", "", 1, 12).get("resources");
        assertEquals(1, found.size());
        assertEquals("课程101", ((Map<?,?>)found.get(0)).get("title"));
        Map<String,Object> reviews = controller.community("admin", "review", "", 11, 10);
        assertEquals(105L, reviews.get("total"));
        assertEquals(5, ((List<?>)reviews.get("items")).size());
        assertEquals(1, ((List<?>) controller.community("admin", "review", "评价101", 1, 10).get("items")).size());
    }

    @Test void nonAdminsAndInvalidSelectionsCannotPublish() {
        for (String auth : List.of("teacher","student")) {
            assertEquals(403, assertThrows(BusinessException.class, () -> controller.approveBatch(auth, new AdminController.ReviewBatchRequest(List.of(1L)))).getCode());
            assertEquals(403, assertThrows(BusinessException.class, () -> controller.resources(auth,"","",1,12)).getCode());
            assertEquals(403, assertThrows(BusinessException.class, () -> controller.community(auth,"review","",1,10)).getCode());
        }
        assertThrows(BusinessException.class, () -> controller.approveBatch("admin", new AdminController.ReviewBatchRequest(List.of())));
        assertThrows(BusinessException.class, () -> controller.approveBatch("admin", new AdminController.ReviewBatchRequest(List.of(-1L))));
        assertThrows(BusinessException.class, () -> controller.resources("admin", "", "invalid", 1, 12));
        assertThrows(BusinessException.class, () -> controller.resources("admin", "", "", 0, 12));
        assertEquals(0, jdbc.queryForObject("select count(*) from resources where status=1", Integer.class));
    }
}
