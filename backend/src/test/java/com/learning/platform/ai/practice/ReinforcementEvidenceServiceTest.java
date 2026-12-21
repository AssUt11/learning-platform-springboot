package com.learning.platform.ai.practice;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import java.util.*;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;

class ReinforcementEvidenceServiceTest {
    JdbcTemplate jdbc;
    ReinforcementEvidenceService service;
    ObjectMapper json = new ObjectMapper();
    @BeforeEach void setup() {
        var ds = new JdbcDataSource();
        ds.setURL("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(ds);
        jdbc.execute("create table ai_practice_sessions(id bigint auto_increment primary key,quiz_id varchar(36),user_id bigint,course_id bigint,lesson_id bigint,practice_scope varchar(20),source_quiz_id varchar(36),questions_json text,answers_json text,submitted_at timestamp)");
        service = new ReinforcementEvidenceService(jdbc, json);
    }
    Map<String,Object> question(String topic) {
        return Map.of("answer", 0, "knowledgePoints", List.of(topic), "sourceLessonTitle", "面向对象");
    }
    void quiz(String id,long user,long lesson,String scope,String source,List<Map<String,Object>> questions,List<Integer> answers) throws Exception {
        jdbc.update("insert into ai_practice_sessions(quiz_id,user_id,course_id,lesson_id,practice_scope,source_quiz_id,questions_json,answers_json,submitted_at) values(?,?,12,?,?,?,?,?,'2026-12-12 10:00:00')",
            id,user,lesson,scope,source,json.writeValueAsString(questions),json.writeValueAsString(answers));
    }
    @Test void noQuizDoesNotUseAnotherStudentOrLessonOrCourseTest() throws Exception {
        quiz("other-user",8,34,"lesson",null,List.of(question("继承")),List.of(1));
        quiz("other-lesson",7,35,"lesson",null,List.of(question("多态")),List.of(1));
        quiz("course-test",7,34,"course",null,List.of(question("封装")),List.of(1));
        var state=service.state(7,12,34);
        assertEquals(false,state.get("eligible")); assertEquals("先完成本节测验",state.get("reason"));
    }
    @Test void onlyWrongTopicsAreEligibleAndNoAnswerIsExposed() throws Exception {
        quiz("base",7,34,"lesson",null,List.of(question("封装"),question("继承")),List.of(0,1));
        var state=service.state(7,12,34);
        assertEquals(List.of("继承"),state.get("knowledgePoints")); assertEquals(1,state.get("remainingCount"));
        assertEquals(50,state.get("effectiveScore")); assertEquals("base",state.get("sourceQuizId"));
        assertFalse(service.publicState(state).containsKey("targets"));
    }
    @Test void allCorrectHasAnExplicitEmptyState() throws Exception {
        quiz("base",7,34,"lesson",null,List.of(question("继承")),List.of(0));
        var state=service.state(7,12,34);
        assertEquals(false,state.get("eligible")); assertEquals("本次无待强化知识点",state.get("reason"));
        assertEquals(100,state.get("effectiveScore"));
    }
    @Test void correctReinforcementOnlyResolvesItsOriginalQuestion() throws Exception {
        quiz("base",7,34,"lesson",null,List.of(question("封装"),question("继承"),question("多态")),List.of(0,1,1));
        var followup = new LinkedHashMap<>(question("继承")); followup.put("sourceQuestionIndex",1);
        quiz("fix",7,34,"reinforcement","base",List.of(followup),List.of(0));
        var state=service.state(7,12,34);
        assertEquals(List.of("多态"),state.get("knowledgePoints")); assertEquals(66,state.get("effectiveScore"));
        assertEquals(66,service.feedback(7).get("base").score());
        assertTrue(service.feedback(8).isEmpty());
        // A fresh lesson quiz starts a new evidence chain; earlier reinforcement cannot resolve it.
        quiz("new-base",7,34,"lesson",null,List.of(question("继承")),List.of(1));
        assertEquals(List.of("继承"),service.state(7,12,34).get("knowledgePoints"));
    }
    @Test void failedOrUnrelatedReinforcementCannotRaiseMastery() throws Exception {
        quiz("base",7,34,"lesson",null,List.of(question("继承")),List.of(1));
        var followup = new LinkedHashMap<>(question("继承")); followup.put("sourceQuestionIndex",0);
        quiz("other-chain",7,34,"reinforcement","old-base",List.of(followup),List.of(0));
        quiz("failed",7,34,"reinforcement","base",List.of(followup),List.of(1));
        assertEquals(0,service.state(7,12,34).get("effectiveScore"));
        quiz("fixed",7,34,"reinforcement","base",List.of(followup),List.of(0));
        assertEquals(false,service.state(7,12,34).get("eligible"));
        assertEquals(100,service.state(7,12,34).get("effectiveScore"));
    }
    @Test void incompleteHistoricalAnswersRequireARealRetake() {
        jdbc.update("insert into ai_practice_sessions(quiz_id,user_id,course_id,lesson_id,practice_scope,questions_json,answers_json,submitted_at) values('broken',7,12,34,'lesson','[{\"answer\":0}]','[]','2026-12-12 10:00:00')");
        assertEquals(409,assertThrows(BusinessException.class,()->service.state(7,12,34)).getCode());
    }
    @Test void malformedAnswerIndexesCannotBecomeACompletedQuiz() throws Exception {
        quiz("bad-index",7,34,"lesson",null,List.of(question("继承")),List.of(7));
        assertEquals(409,assertThrows(BusinessException.class,()->service.state(7,12,34)).getCode());
        quiz("empty",7,34,"lesson",null,List.of(),List.of());
        assertThrows(BusinessException.class,()->service.state(7,12,34));
    }
    @Test void malformedOrRepeatedFeedbackCannotCountTwice() throws Exception {
        quiz("base",7,34,"lesson",null,List.of(question("继承"),question("多态")),List.of(1,1));
        var correction = new LinkedHashMap<>(question("继承"));
        correction.put("sourceQuestionIndex",0);
        quiz("fix1",7,34,"reinforcement","base",List.of(correction),List.of(0));
        quiz("fix2",7,34,"reinforcement","base",List.of(correction),List.of(0));
        correction.put("sourceQuestionIndex",1);
        correction.put("answer",7);
        quiz("malformed",7,34,"reinforcement","base",List.of(correction),List.of(7));
        assertEquals(List.of("多态"), service.state(7,12,34).get("knowledgePoints"));
        assertEquals(50,service.feedback(7).get("base").score());
    }
}
