package com.learning.platform.ai.practice;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.ai.application.AiUserRateLimiter;
import com.learning.platform.ai.config.AiProperties;
import com.learning.platform.ai.domain.AiModelProvider;
import com.learning.platform.ai.model.AiModelContext;
import com.learning.platform.exception.BusinessException;
import com.learning.platform.service.CourseContentValidationService;
import com.learning.platform.vo.CourseContentValidationResult;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;

class AssessmentGenerationServiceTest {
    JdbcTemplate jdbc;ObjectMapper mapper=new ObjectMapper();PracticeService practice;
    AssessmentPreparationService preparation;AssessmentGenerationStore store;AssessmentGenerationService service;
    AiModelProvider provider=mock(AiModelProvider.class);
    AtomicInteger calls=new AtomicInteger();List<String> prompts=new CopyOnWriteArrayList<>(),models=new CopyOnWriteArrayList<>();
    CountDownLatch hold;
    String material="事务用于保证一致性。索引用于加速数据查找。提交表示确认修改。隔离级别用于控制并发读取。".repeat(4);
    @BeforeEach void setup()throws Exception{
        var ds=new JdbcDataSource();ds.setURL("jdbc:h2:mem:"+UUID.randomUUID()+";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");jdbc=new JdbcTemplate(ds);
        for(String sql:List.of(
            "create table resources(id bigint primary key,title varchar(100),status int,review_status varchar(20),lifecycle_status varchar(20))",
            "create table courses(id bigint primary key,legacy_resource_id bigint)",
            "create table course_chapters(id bigint primary key,course_id bigint,status varchar(20),sort_order int,title varchar(100))",
            "create table course_lessons(id bigint primary key,chapter_id bigint,title varchar(100),lesson_type varchar(20),status varchar(20),sort_order int)",
            "create table lesson_progress(user_id bigint,lesson_id bigint,progress_percent int,completed int)",
            "create table lesson_assets(id bigint primary key,lesson_id bigint,status int,transcoding_status varchar(20),content_text text)",
            "create table catalog_learning_upgrades(video_lesson_id bigint)",
            "create table lesson_knowledge_topics(lesson_id bigint,topic_title varchar(100))",
            "create table ai_conversation(id bigint primary key,user_id bigint,course_id bigint,lesson_id bigint,status varchar(20))",
            "create table ai_message(id bigint primary key,conversation_id bigint,role varchar(20),status varchar(20),content text)",
            "create table course_questions(id bigint primary key,resource_id bigint,student_id bigint,content text)",
            "create table ai_practice_sessions(id bigint auto_increment primary key,quiz_id varchar(36) unique,user_id bigint,course_id bigint,lesson_id bigint,difficulty varchar(20),practice_scope varchar(20) default 'lesson',assessment_chapter_id bigint null,assessment_mode varchar(20) default 'adaptive',questions_json mediumtext,answers_json text,score int,provider_code varchar(40),model_code varchar(160),created_at timestamp(3) default current_timestamp(3),submitted_at timestamp(3))"
        ))jdbc.execute(sql);
        jdbc.update("insert into resources values(10,'数据库课程',1,'approved','active'),(20,'另一课程',1,'approved','active')");
        jdbc.update("insert into courses values(100,10),(200,20)");jdbc.update("insert into course_chapters values(1000,100,'published',1,'事务与索引')");
        jdbc.update("insert into course_lessons values(11,1000,'事务与隔离','article','published',1),(12,1000,'索引与查询','article','published',2)");
        jdbc.update("insert into lesson_progress values(1,11,100,1),(1,12,100,1),(2,11,0,0),(2,12,0,0)");
        jdbc.update("insert into lesson_assets values(1,11,1,'ready',?),(2,12,1,'ready',?)",material,material);
        jdbc.update("insert into ai_conversation values(1,1,10,11,'active'),(2,2,10,11,'active'),(3,1,20,11,'active')");
        jdbc.update("insert into ai_message values(1,1,'USER','completed','事务隔离如何影响并发读取？'),(2,2,'USER','completed','另一学生的秘密问题'),(3,3,'USER','completed','另一课程的秘密问题'),(4,1,'ASSISTANT','completed','不应作为学生提问')");
        jdbc.update("insert into course_questions values(1,10,1,'索引为什么可以加速查询？'),(2,10,2,'另一学生课程问答秘密')");
        var props=new AiProperties();props.setEnabled(true);props.setRateLimitPerMinute(100);
        var validation=mock(CourseContentValidationService.class);var complete=mock(CourseContentValidationResult.class);when(complete.isContentComplete()).thenReturn(true);when(validation.validatePublic(10L)).thenReturn(complete);
        var personalization=new PracticePersonalizationService(jdbc,mapper);var limiter=new AiUserRateLimiter(props);
        practice=new PracticeService(jdbc,mapper,provider,props,limiter,validation,personalization);
        preparation=new AssessmentPreparationService(jdbc,personalization);store=new AssessmentGenerationStore(jdbc,mapper);store.schema();
        service=new AssessmentGenerationService(practice,preparation,store,provider,mapper,props,limiter);
        when(provider.providerCode()).thenReturn("fixture");when(provider.modelCode()).thenAnswer(invocation->AiModelContext.current());
        normalModel(0);
    }
    @AfterEach void cleanup(){if(hold!=null)hold.countDown();service.close();}

    @Test void pairedReadingSupportsVideoQuizAndReinforcementWithoutMovingTheResult() throws Exception {
        jdbc.execute("alter table ai_practice_sessions add column source_quiz_id varchar(36)");
        jdbc.update("insert into course_lessons values(13,1000,'事务与隔离 · 讲解视频','video','published',3)");
        jdbc.update("update lesson_assets set content_text=? where lesson_id=12", "其他课时讲义不应出现在题目里。".repeat(6));
        when(provider.chatTurn(anyList(), anyList(), eq(true), any())).thenAnswer(call -> {
            List<Map<String, Object>> messages = call.getArgument(0);
            String prompt = String.valueOf(messages.get(1).get("content"));
            assertTrue(prompt.contains("事务用于保证一致性。"));
            assertFalse(prompt.contains("其他课时讲义"));
            String stem = calls.incrementAndGet() == 1 ? "事务的作用是什么？" : "转账时事务能起到什么作用？";
            return reply(List.of(Map.of("stem", stem, "options", List.of("保证一致性", "更换字体", "隐藏课程", "关闭窗口"),
                "answer", 0, "explanation", "事务用于保证一致性。", "reference", "事务用于保证一致性。")));
        });
        var quiz = practice.generate(1, 10, 13);
        assertEquals(13L, quiz.get("lessonId"));
        var result = practice.submit(1, (String) quiz.get("quizId"), List.of(1));
        assertEquals(List.of("事务与隔离"), new ArrayList<>((Collection<?>) result.get("wrongKnowledgePoints")));
        var retry = practice.generateReinforcement(1, 10, 13);
        assertEquals(13L, retry.get("lessonId"));
        assertEquals(100, practice.submit(1, (String) retry.get("quizId"), List.of(0)).get("score"));
        assertEquals(false, practice.reinforcementState(1, 10, 13).get("eligible"));
        assertEquals(false, practice.latest(1, 10, 11).get("available"));
    }

    @Test void videoRejectsUnrelatedUnpublishedOrAmbiguousReadingsAndPrefersOwnTranscript() throws Exception {
        jdbc.update("insert into course_lessons values(13,1000,'事务 · 视频讲解','video','published',3)");
        jdbc.update("insert into course_chapters values(1001,100,'published',2,'另一个章节'),(2000,200,'published',1,'另一门课程')");
        jdbc.update("""
            insert into course_lessons values(14,1001,'事务','article','published',1),
            (15,2000,'事务','article','published',1),(16,1000,'事务','article','draft',4),
            (17,1000,'事务 · 图文精讲','article','published',5)
            """);
        jdbc.update("insert into lesson_assets values(3,14,1,'ready',?),(4,15,1,'ready',?),(5,16,1,'ready',?),(6,17,1,'pending',?)",
            material, material, material, material);
        assertEquals(409, assertThrows(BusinessException.class, () -> practice.generate(1, 10, 13)).getCode());
        jdbc.update("update lesson_assets set transcoding_status='ready' where lesson_id=17");
        var personalization = new PracticePersonalizationService(jdbc, mapper);
        assertEquals(17L, personalization.plan(1, 10, 13L, false, null).summary().get("readingLessonId"));
        jdbc.update("update course_lessons set status='published' where id=16");
        assertEquals(409, assertThrows(BusinessException.class, () -> practice.generate(1, 10, 13)).getCode());
        jdbc.update("update course_lessons set status='draft' where id=16");
        jdbc.update("insert into lesson_assets values(7,13,1,'ready',?)", "视频本身具有完整文字摘要。".repeat(6));
        var video = personalization.plan(1, 10, 13L, false, null);
        assertTrue(video.evidence().contains("视频本身具有完整文字摘要"));
        assertFalse(video.summary().containsKey("readingLessonId"));
        verify(provider, never()).chatTurn(anyList(), anyList(), eq(true), any());
    }

    void normalModel(int failAt)throws Exception{
        when(provider.chatTurn(anyList(),anyList(),eq(true),any())).thenAnswer(invocation->{
            int call=calls.incrementAndGet();models.add(AiModelContext.current());
            List<Map<String,Object>> input=invocation.getArgument(0);prompts.add(String.valueOf(input.get(1).get("content")));
            if(call==failAt)throw new java.io.IOException("temporary fixture failure");
            if(hold!=null&&call==2)hold.await(5,TimeUnit.SECONDS);
            var drafts = new ArrayList<>(slotNumbers(input).stream().map(slot -> draft(slot, "在第"+slot+"个事务案例中，事务用于什么？")).toList());
            Collections.reverse(drafts);
            return reply(drafts);
        });
    }
    List<Integer> slotNumbers(List<Map<String,Object>> messages) {
        return String.valueOf(messages.get(1).get("content")).lines().filter(line -> line.startsWith("题号："))
            .map(line -> Integer.valueOf(line.substring("题号：".length()))).toList();
    }
    Map<String,Object> draft(int slot, String stem) {
        return Map.of("slot", slot, "stem", stem, "distractors", List.of("更换字体", "隐藏课程", "关闭窗口"), "explanation", "依据当前课时的实际讲义。");
    }
    com.fasterxml.jackson.databind.JsonNode reply(List<Map<String,Object>> drafts) {
        return mapper.valueToTree(Map.of("message", Map.of("content", store.encode(Map.of("questions", drafts)))));
    }
    @SuppressWarnings("unchecked") List<Integer> answers(String id) {
        var questions = (List<Map<String,Object>>) store.owned(1, 10, id).get("questions");
        return questions.stream().map(question -> ((Number) question.get("answer")).intValue()).toList();
    }
    Map<String,Object> waitJob(String id)throws Exception{
        long deadline=System.currentTimeMillis()+10000;
        while(System.currentTimeMillis()<deadline){var job=store.owned(1,10,id);if(Set.of("completed","failed").contains(job.get("status")))return job;Thread.sleep(15);}
        throw new AssertionError("Assessment did not complete");
    }
    @SuppressWarnings("unchecked") Map<String,Object> jobOf(Map<String,Object> response){return (Map<String,Object>)response.get("generation");}

    @Test void completeFifteenQuestionTestUsesOwnQuestionsAndGradesWithoutLeakingAnswers()throws Exception{
        var response=AiModelContext.withModel("model-A",()->service.start(1,10,"基础",15,"希望加强事务隔离与索引的区别"));
        String id=String.valueOf(jobOf(response).get("id"));var job=waitJob(id);
        assertEquals("completed",job.get("status"),String.valueOf(job.get("error")));
        var state=service.state(1,10);var quiz=(Map<?,?>)state.get("quiz");var questions=(List<Map<String,Object>>)quiz.get("questions");
        assertEquals(15,questions.size());assertEquals(8,calls.get());assertEquals(Set.of("model-A"),new HashSet<>(models));
        assertTrue(String.valueOf(questions.get(0).get("stem")).contains("第1个"));
        assertTrue(String.valueOf(questions.get(1).get("stem")).contains("第2个"));
        assertEquals(15,questions.stream().map(q->q.get("stem")).distinct().count());
        assertEquals(2,questions.stream().map(q->q.get("sourceLessonId")).distinct().count());
        for(var question:questions){assertFalse(question.containsKey("answer"));assertFalse(question.containsKey("reference"));assertFalse(question.containsKey("explanation"));}
        assertTrue(prompts.stream().allMatch(prompt->prompt.contains("事务隔离")&&prompt.contains("希望加强")));
        assertTrue(prompts.stream().noneMatch(prompt->prompt.contains("秘密问题")||prompt.contains("秘密")));
        assertFalse(jobOf(state).containsKey("questions"));assertFalse(jobOf(state).containsKey("prepared"));
        assertEquals(id,service.start(1,10,"基础",10,"").get("quizId"));assertEquals(8,calls.get());
        assertThrows(BusinessException.class,()->practice.submit(1,id,Collections.nCopies(14,0)));
        var graded=practice.submit(1,id,answers(id));assertEquals(100,graded.get("score"));
        assertEquals("巩固",service.state(1,10).get("nextDifficulty"));
        assertThrows(BusinessException.class,()->practice.submit(2,id,Collections.nCopies(15,0)));
    }
    @Test void partiallyGeneratedSetIsNotPublishedAndRepeatedClicksReuseTheSameTask()throws Exception{
        hold=new CountDownLatch(1);
        var response=service.start(1,10,"基础",10,"");String id=String.valueOf(jobOf(response).get("id"));
        long deadline=System.currentTimeMillis()+5000;
        while(calls.get()<2&&System.currentTimeMillis()<deadline)Thread.sleep(10);
        var state=service.state(1,10);assertEquals(true,state.get("generating"));assertNull(state.get("quiz"));assertEquals(1,((Number)jobOf(state).get("completedQuestions")).intValue());
        assertEquals(id,jobOf(service.start(1,10,"基础",15,"换一套")).get("id"));
        assertEquals(0,jdbc.queryForObject("select count(*) from ai_practice_sessions",Integer.class));
        hold.countDown();assertEquals("completed",waitJob(id).get("status"));
    }
    @Test void failureResumesSavedQuestionsAndKeepsOriginalModelAfterSelectionChanges()throws Exception{
        normalModel(2);
        var response=AiModelContext.withModel("model-A",()->service.start(1,10,"基础",10,"事务",new AssessmentScope(1000L,"normal")));String id=String.valueOf(jobOf(response).get("id"));
        var failed=waitJob(id);assertEquals("failed",failed.get("status"));assertEquals(1,((Number)failed.get("completedQuestions")).intValue());
        assertNull(service.state(1,10).get("quiz"));
        assertThrows(BusinessException.class,()->service.retry(2,10,id));
        jdbc.update("delete from lesson_progress where user_id=1");
        AiModelContext.withModel("model-B",()->service.retry(1,10,id));
        assertEquals("completed",waitJob(id).get("status"));assertEquals(7,calls.get());assertEquals(Set.of("model-A"),new HashSet<>(models));
        assertEquals("normal",waitJob(id).get("mode"));assertEquals(1000L,((Number)waitJob(id).get("chapterId")).longValue());
        assertEquals(1,jdbc.queryForObject("select count(*) from ai_practice_sessions",Integer.class));
    }
    @Test void boundsDifficultyAndScopeAreValidatedBeforeCreatingJobs()throws Exception{
        assertThrows(BusinessException.class,()->service.start(1,10,"基础",9,""));
        assertThrows(BusinessException.class,()->service.start(1,10,"基础",16,""));
        assertThrows(BusinessException.class,()->service.start(1,10,"基础",10,"字".repeat(601)));
        assertThrows(BusinessException.class,()->service.start(1,10,"困难",10,""));
        assertThrows(BusinessException.class,()->service.start(1,10,"基础",10,"",new AssessmentScope(9999L,"normal")));
        assertThrows(BusinessException.class,()->new AssessmentScope(-1L,"normal"));
        assertThrows(BusinessException.class,()->new AssessmentScope(null,"unknown"));
        assertEquals(0,jdbc.queryForObject("select count(*) from ai_assessment_generations",Integer.class));verifyNoInteractions(provider);
    }
    @Test void duplicateQuestionsCannotBeUsedToFillTheRequiredCount()throws Exception{
        when(provider.chatTurn(anyList(),anyList(),eq(true),any())).thenAnswer(invocation ->
            reply(slotNumbers(invocation.getArgument(0)).stream().map(slot -> draft(slot, "事务用于什么？")).toList()));
        var response=service.start(1,10,"基础",12,"");var failed=waitJob(String.valueOf(jobOf(response).get("id")));
        assertEquals("failed",failed.get("status"));assertEquals(1,((Number)failed.get("completedQuestions")).intValue());
        assertEquals(0,jdbc.queryForObject("select count(*) from ai_practice_sessions",Integer.class));
    }
    @Test void unstudiedChapterCanGenerateAdvancedNormalTestWithoutOtherChapterContent()throws Exception{
        jdbc.update("delete from lesson_progress where user_id=1");
        jdbc.update("insert into course_chapters values(1001,100,'published',2,'查询优化')");
        jdbc.update("insert into course_lessons values(13,1001,'查询执行计划','article','published',1)");
        jdbc.update("insert into lesson_assets values(3,13,1,'ready',?)",material);
        var scope=new AssessmentScope(1001L,"normal");
        var response=service.start(1,10,"进阶",10,"",scope);String id=String.valueOf(jobOf(response).get("id"));
        assertEquals("completed",waitJob(id).get("status"));
        var state=service.state(1,10,scope);assertEquals(0,state.get("completedLessons"));
        var quiz=(Map<?,?>)state.get("quiz");var questions=(List<Map<String,Object>>)quiz.get("questions");
        assertEquals(10,questions.size());
        assertTrue(questions.stream().allMatch(question->((Number)question.get("sourceLessonId")).longValue()==13L));
        assertTrue(prompts.stream().allMatch(prompt->prompt.contains("查询执行计划")&&!prompt.contains("本课程近期提问")));
        assertNull(service.state(1,10).get("quiz"));
        assertNull(service.state(1,10,new AssessmentScope(1000L,"normal")).get("quiz"));
        assertNull(service.state(1,10,new AssessmentScope(1001L,"adaptive")).get("quiz"));
        assertEquals(id,service.start(1,10,"基础",15,"",scope).get("quizId"));
        assertEquals(100,practice.submit(1,id,answers(id)).get("score"));
        assertEquals(0,service.state(1,10,scope).get("completedLessons"));
        assertNull(((Map<?,?>)((List<?>)service.state(1,10,new AssessmentScope(1000L,"normal")).get("stages")).get(2)).get("bestScore"));
    }

    @Test void normalDoesNotUsePersonalHistoryWhileAdaptiveUsesOwnChapterEvidence()throws Exception{
        jdbc.update("update ai_message set content='索引怎么加速查询？' where id=1");
        String quiz=store.encode(List.of(Map.of("stem","历史错题？","answer",0,"reference","索引用于加速数据查找。")));
        jdbc.update("insert into ai_practice_sessions(quiz_id,user_id,course_id,lesson_id,difficulty,questions_json,answers_json,score,practice_scope,submitted_at) values('wrong',1,10,12,'基础',?,'[1]',0,'lesson',current_timestamp)",quiz);
        var normal=preparation.prepare(1,10,"基础",10,"",new AssessmentScope(1000L,"normal"));
        var adaptive=preparation.prepare(1,10,"基础",10,"",new AssessmentScope(1000L,"adaptive"));
        var normalSummary=(Map<?,?>)normal.get("summary");var adaptiveSummary=(Map<?,?>)adaptive.get("summary");
        assertEquals(0,normalSummary.get("askedQuestionCount"));assertNull(normalSummary.get("recentAccuracy"));
        assertFalse(normal.get("context").toString().contains("索引怎么加速查询"));
        assertEquals(11L,((Number)((Map<?,?>)((List<?>)normal.get("slots")).get(0)).get("lessonId")).longValue());
        assertEquals(12L,((Number)((Map<?,?>)((List<?>)adaptive.get("slots")).get(0)).get("lessonId")).longValue());
        assertEquals(1,adaptiveSummary.get("askedQuestionCount"));assertEquals(0,adaptiveSummary.get("recentAccuracy"));
        assertFalse(adaptive.get("context").toString().contains("秘密"));
    }

    @Test void zeroHistoryAdaptiveSetCanBeGeneratedAndGradedWithoutWritingLearningProgress()throws Exception{
        jdbc.update("delete from lesson_progress where user_id=1");
        jdbc.update("delete from ai_message");jdbc.update("delete from course_questions");
        var response=service.start(1,10,"基础",12,"",new AssessmentScope(null,"adaptive"));
        String id=String.valueOf(jobOf(response).get("id"));assertEquals("completed",waitJob(id).get("status"));
        assertEquals(7,calls.get());
        var state=service.state(1,10);var quiz=(Map<?,?>)state.get("quiz");
        var summary=(Map<?,?>)quiz.get("personalization");assertNull(summary.get("recentAccuracy"));
        assertTrue(summary.get("reason").toString().contains("诊断"));
        assertEquals(100,practice.submit(1,id,answers(id)).get("score"));
        assertEquals(0,jdbc.queryForObject("select count(*) from lesson_progress where user_id=1",Integer.class));
    }

    @Test void legacySchemaMigrationPreservesSavedQuizAndCanBeRepeated(){
        jdbc.execute("alter table ai_practice_sessions drop column assessment_chapter_id");
        jdbc.execute("alter table ai_practice_sessions drop column assessment_mode");
        jdbc.update("insert into ai_practice_sessions(quiz_id,user_id,course_id,lesson_id,difficulty,questions_json,practice_scope) values('legacy',1,10,11,'基础','[]','course')");
        for(int i=0;i<2;i++){
            PracticeSchemaInitializer.ensureColumn(jdbc,"ai_practice_sessions","assessment_chapter_id","bigint null");
            PracticeSchemaInitializer.ensureColumn(jdbc,"ai_practice_sessions","assessment_mode","varchar(20) not null default 'adaptive'");
            store.schema();
        }
        assertEquals("legacy",((Map<?,?>)service.state(1,10).get("quiz")).get("quizId"));
        assertEquals(false,((Map<?,?>)service.state(1,10).get("quiz")).get("available"));
        assertEquals(409, assertThrows(BusinessException.class, () -> practice.submit(1, "legacy", List.of())).getCode());
        assertNull(service.state(1,10,new AssessmentScope(null,"normal")).get("quiz"));
        assertNotNull(service.start(1,10,"基础",10,"").get("generation"));
    }

    @Test void withdrawnCourseCannotPublishASetWhileGenerationIsInFlight()throws Exception{
        hold=new CountDownLatch(1);var response=service.start(1,10,"基础",10,"");String id=String.valueOf(jobOf(response).get("id"));
        long deadline=System.currentTimeMillis()+5000;while(calls.get()<2&&System.currentTimeMillis()<deadline)Thread.sleep(10);
        jdbc.update("update resources set status=0 where id=10");hold.countDown();
        assertEquals("failed",waitJob(id).get("status"));assertEquals(0,jdbc.queryForObject("select count(*) from ai_practice_sessions",Integer.class));
    }

    @Test void incompleteBatchRetriesOnlyTheMissingSlotAndKeepsTheValidDraft() throws Exception {
        List<List<Integer>> requests = new ArrayList<>();
        when(provider.chatTurn(anyList(), anyList(), eq(true), any())).thenAnswer(invocation -> {
            var slots = slotNumbers(invocation.getArgument(0));
            requests.add(slots);
            var returned = requests.size() == 2 ? List.of(3) : slots;
            return reply(returned.stream().map(slot -> draft(slot, "案例" + slot + "中如何使用事务？")).toList());
        });
        var response = service.start(1, 10, "基础", 12, "");
        String id = String.valueOf(jobOf(response).get("id"));
        var job = waitJob(id);
        assertEquals("completed", job.get("status"), String.valueOf(job.get("error")));
        assertEquals(8, requests.size());
        assertEquals(List.of(List.of(1), List.of(2, 3), List.of(2), List.of(4, 5)), requests.subList(0, 4));
        assertEquals(100, practice.submit(1, id, answers(id)).get("score"));
    }
}
