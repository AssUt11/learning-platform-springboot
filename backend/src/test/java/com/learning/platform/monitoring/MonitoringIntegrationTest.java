package com.learning.platform.monitoring;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static com.learning.platform.monitoring.MonitoringDataService.*;
import com.fasterxml.jackson.databind.*;
import com.learning.platform.ai.application.AiUserRateLimiter;
import com.learning.platform.ai.config.AiProperties;
import com.learning.platform.ai.domain.*;
import com.learning.platform.ai.model.AiModelContext;
import com.learning.platform.exception.BusinessException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.zip.ZipFile;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;

class MonitoringIntegrationTest {
    @TempDir Path reports;
    JdbcTemplate jdbc;
    ObjectMapper json=new ObjectMapper();
    MonitoringStore store;
    MonitoringDataService data;
    MonitoringService service;
    AiModelProvider provider;
    Map<String,Object> teacher=obj("id",3L,"name","陈老师","role","teacher");
    Map<String,Object> alice=obj("id",1L,"name","小林","role","student");
    Map<String,Object> bob=obj("id",2L,"name","小周","role","student");
    String day=LocalDate.now(ZoneId.of("Asia/Shanghai")).minusDays(1).toString();
    @BeforeEach void setup() throws Exception {
        JdbcDataSource source=new JdbcDataSource();source.setURL("jdbc:h2:mem:"+UUID.randomUUID()+";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");jdbc=new JdbcTemplate(source);
        for(String ddl:List.of(
            "create table users(id bigint primary key,name varchar(80),email varchar(100),role varchar(20))",
            "create table resources(id bigint primary key,title varchar(180),teacher_id bigint,status int,review_status varchar(20),lifecycle_status varchar(20))",
            "create table courses(id bigint primary key,legacy_resource_id bigint)",
            "create table course_chapters(id bigint primary key,course_id bigint,status varchar(20))",
            "create table course_lessons(id bigint primary key,chapter_id bigint,status varchar(20))",
            "create table lesson_progress(user_id bigint,lesson_id bigint,progress_percent int,completed int)",
            "create table learning_records(student_id bigint,resource_id bigint,progress int)",
            "create table ai_practice_sessions(id bigint,user_id bigint,course_id bigint,questions_json text,answers_json text,score int,submitted_at timestamp)",
            "create table learning_activity_daily(user_id bigint,lesson_id bigint,activity_date date,active_seconds bigint,event_count bigint)",
            "create table learning_activity_metadata(track_key varchar(64),started_at timestamp)"))jdbc.execute(ddl);
        jdbc.update("insert into users values(1,'小林','alice@test.local','student'),(2,'小周','bob@test.local','student'),(3,'陈老师','teacher@test.local','teacher'),(4,'其他老师','other@test.local','teacher')");
        jdbc.update("insert into resources values(10,'数据库',3,1,'approved','active'),(20,'网络安全',4,1,'approved','active')");
        jdbc.update("insert into courses values(100,10),(200,20)");jdbc.update("insert into course_chapters values(1000,100,'published'),(2000,200,'published')");
        jdbc.update("insert into course_lessons values(11,1000,'published'),(12,1000,'published'),(21,2000,'published')");jdbc.update("insert into lesson_progress values(1,11,40,0),(2,21,100,1)");
        jdbc.update("insert into learning_activity_daily values(1,11,?,600,3)",day);
        jdbc.update("insert into learning_activity_metadata values('lesson-activity-v1',?)",day+" 00:00:00");
        jdbc.update("insert into ai_practice_sessions values(1,1,10,?,?,50,?)","[{\"sourceLessonTitle\":\"事务与索引\",\"answer\":0},{\"sourceLessonTitle\":\"事务与索引\",\"answer\":1}]","[0,0]",day+" 12:00:00");
        store=new MonitoringStore(jdbc,json);store.schema();data=new MonitoringDataService(jdbc,json);provider=mock(AiModelProvider.class);when(provider.providerCode()).thenReturn("test");when(provider.modelCode()).thenReturn("fake-evidence-model");
        AiProperties properties=new AiProperties();properties.setEnabled(true);properties.setRateLimitPerMinute(100);
        service=new MonitoringService(store,data,new MonitoringImportParser(),new MonitoringWordReport(),provider,properties,new AiUserRateLimiter(properties),reports.toString());
        successfulModel();
    }
    @AfterEach void close(){service.stop();}
    void successfulModel()throws Exception {doReturn(json.readTree("{\"message\":{\"content\":\"事务与索引测验有错误，应先复习原题所涉及的事务一致性，再通过一次新测验验证理解。\"}}" )).when(provider).chatTurn(anyList(),anyList(),eq(false),any());}
    MockMultipartFile csv(String value){return new MockMultipartFile("files","学习明细.csv","text/csv",value.getBytes(StandardCharsets.UTF_8));}
    Map<String,Object> request(String source,Object target,String importId){return obj("studentId",target,"source",source,"importId",importId,"startDate",LocalDate.parse(day).minusDays(7).toString(),"endDate",day);}
    Map<String,Object> waitTask(Map<String,Object> actor,String id)throws Exception {long end=System.currentTimeMillis()+10000;Map<String,Object> value;do{value=service.task(actor,id);if(Set.of("completed","failed").contains(text(value.get("status"))))return value;Thread.sleep(20);}while(System.currentTimeMillis()<end);throw new AssertionError("Task did not finish");}

    @Test void authorizedPlatformAnalysisRunsFourStepsAndEmbedsFiveCharts()throws Exception {
        long progressRows=jdbc.queryForObject("select count(*) from lesson_progress",Long.class);
        var task=service.create(alice,request("platform",1,null));var completed=waitTask(alice,text(task.get("id")));
        assertEquals("completed",completed.get("status"),text(completed.get("error")));
        assertTrue(maps(completed.get("steps")).stream().allMatch(s->s.get("status").equals("completed")));
        Map<String,Object> report=(Map<String,Object>)completed.get("report"),metrics=(Map<String,Object>)report.get("metrics");
        assertEquals(1,number(metrics.get("courseCount")));assertEquals(20.0,decimal(metrics.get("averageProgress")));
        assertEquals(10.0,decimal(metrics.get("studyMinutes")));assertEquals(1,number(metrics.get("activeDays")));
        assertEquals(50.0,decimal(maps(report.get("weakTopics")).get(0).get("accuracy")));
        var quality=(Map<String,Object>)report.get("learningQuality");
        assertEquals(2,number(quality.get("questionCount")));assertEquals(1,number(quality.get("correctCount")));
        assertEquals(6,maps(quality.get("dimensions")).size());
        assertEquals(1,number(quality.get("observedDays")),"Exclude dates before tracking began");
        assertNull(maps(quality.get("dimensions")).stream().filter(d->"topicAttainment".equals(d.get("key"))).findFirst().orElseThrow().get("value"),"Two questions cannot establish topic attainment");
        assertTrue(maps(report.get("recommendations")).stream().allMatch(item -> number(item.get("courseId"))==10), "Do not pad a personal report with unrelated available courses");
        verify(provider,times(3)).chatTurn(anyList(),anyList(),eq(false),any());
        Path file=service.download(alice,text(task.get("id")));
        try(ZipFile zip=new ZipFile(file.toFile())) {
            assertEquals(5,zip.stream().filter(e->e.getName().startsWith("word/media/")).count());
            String document=new String(zip.getInputStream(zip.getEntry("word/document.xml")).readAllBytes(),StandardCharsets.UTF_8);
            assertTrue(document.contains("小林"));assertTrue(document.contains("数据库"));assertTrue(document.contains("20.0%"));assertTrue(document.contains("分析周期"));
            assertTrue(document.contains("学习表现六维分析"));assertTrue(document.contains("答题正确率"));
            assertTrue(document.indexOf("学习诊断与答题表现")<document.indexOf("趋势与课程辅助信息"));
            assertTrue(document.contains("w:w=\"12240\""));assertTrue(document.contains("w:h=\"15840\""));
            assertTrue(document.contains("w:pStyle w:val=\"Title\""));assertTrue(document.contains("w:pStyle w:val=\"Heading1\""));
            assertTrue(document.contains("w:keepNext"));
            assertTrue(document.indexOf("<w:sectPr")>document.lastIndexOf("</w:p>"));
            try(var documentFile=new org.apache.poi.xwpf.usermodel.XWPFDocument(Files.newInputStream(file))){
                long pictures=documentFile.getParagraphs().stream().flatMap(p->p.getRuns().stream()).flatMap(r->r.getEmbeddedPictures().stream()).count();
                assertEquals(5,pictures);
                documentFile.getParagraphs().forEach(p->p.getRuns().forEach(r->r.getCTR().getDrawingList().forEach(d->d.getInlineList().forEach(inline->assertTrue(inline.getExtent().getCx()<=org.apache.poi.util.Units.toEMU(468))))));
            }
        }
        String artifactDir=System.getProperty("monitoring.artifacts");
        if(artifactDir!=null){Path output=Path.of(artifactDir);Files.createDirectories(output);Files.copy(file,output.resolve("fixture-report.docx"),StandardCopyOption.REPLACE_EXISTING);var charts=new MonitoringWordReport();javax.imageio.ImageIO.write(charts.trend(report),"png",output.resolve("trend.png").toFile());javax.imageio.ImageIO.write(charts.completion(report),"png",output.resolve("completion.png").toFile());javax.imageio.ImageIO.write(charts.courses(report),"png",output.resolve("courses.png").toFile());}
        assertEquals(progressRows,jdbc.queryForObject("select count(*) from lesson_progress",Long.class));
        assertThrows(BusinessException.class,()->service.task(bob,text(task.get("id"))));assertThrows(BusinessException.class,()->service.download(bob,text(task.get("id"))));
    }
    @Test void teacherOnlySeesOwnStudentsAndCannotRequestOtherTeachersStudent(){
        assertEquals(List.of(1L),data.students(teacher).stream().map(s->number(s.get("id"))).toList());
        assertThrows(BusinessException.class,()->service.create(teacher,request("platform",2,null)));
        assertThrows(BusinessException.class,()->service.create(alice,request("platform",2,null)));
    }
    @Test void completedCoursesWithWrongAnswersStillProduceReviewActionsAndAllSixIndicators()throws Exception {
        jdbc.update("update lesson_progress set progress_percent=100,completed=1 where user_id=1");
        String questions="[{\"sourceLessonTitle\":\"事务与索引\",\"answer\":0},{\"sourceLessonTitle\":\"事务与索引\",\"answer\":1},{\"sourceLessonTitle\":\"事务与索引\",\"answer\":2}]";
        jdbc.update("insert into ai_practice_sessions values(2,1,10,?,?,66,?)",questions,"[0,1,0]",day+" 13:00:00");
        jdbc.update("insert into ai_practice_sessions values(3,1,10,?,?,100,?)",questions,"[0,1,2]",day+" 14:00:00");
        var task=service.create(alice,request("platform",1,null));var completed=waitTask(alice,text(task.get("id")));
        assertEquals("completed",completed.get("status"),text(completed.get("error")));
        var report=(Map<String,Object>)completed.get("report");var quality=(Map<String,Object>)report.get("learningQuality");
        assertEquals(8,number(quality.get("questionCount")));assertEquals(6,number(quality.get("correctCount")));
        assertTrue(maps(quality.get("dimensions")).stream().allMatch(d->d.get("value") instanceof Number));
        assertTrue(maps(report.get("recommendations")).stream().anyMatch(item->number(item.get("courseId"))==10&&text(item.get("reason")).contains("事务与索引")));
        String artifactDir=System.getProperty("monitoring.artifacts");
        if(artifactDir!=null){Path output=Path.of(artifactDir);Files.createDirectories(output);Files.copy(service.download(alice,text(task.get("id"))),output.resolve("full-quality-report.docx"),StandardCopyOption.REPLACE_EXISTING);javax.imageio.ImageIO.write(new MonitoringWordReport().radar(report),"png",output.resolve("radar.png").toFile());}
    }
    @Test void legacyReportsCanExportNewLayoutFromFrozenDataWithoutCallingModelAgain()throws Exception {
        var task=service.create(alice,request("platform",1,null));var completed=waitTask(alice,text(task.get("id")));
        assertEquals("completed",completed.get("status"));
        var report=(Map<String,Object>)completed.get("report");report.remove("learningQuality");store.save(completed);
        Path current=service.download(alice,text(task.get("id")));Files.delete(current);
        Path original=current.getParent().resolve(task.get("id")+".docx");Files.writeString(original,"previous artifact");
        var reloaded=service.task(alice,text(task.get("id")));
        var quality=(Map<?,?>)((Map<?,?>)reloaded.get("report")).get("learningQuality");
        assertEquals(Boolean.TRUE,quality.get("legacy"));assertNull(quality.get("questionCount"));
        assertTrue(Files.size(service.download(alice,text(task.get("id"))))>0);
        assertEquals("previous artifact",Files.readString(original));
        verify(provider,times(3)).chatTurn(anyList(),anyList(),eq(false),any());
    }
    @Test void itemEvidenceDistinguishesMissingAnswersFromMissingHistoricalDetail(){
        jdbc.update("update ai_practice_sessions set answers_json='[0]'");
        var report=data.collect(alice,obj("id",1L),null,"platform",LocalDate.parse(day).minusDays(7),LocalDate.parse(day));
        var quality=(Map<String,Object>)report.get("learningQuality");
        assertEquals(2,number(quality.get("questionCount")));assertEquals(1,number(quality.get("answeredCount")));assertEquals(1,number(quality.get("correctCount")));
        jdbc.update("update ai_practice_sessions set answers_json='null'");
        report=data.collect(alice,obj("id",1L),null,"platform",LocalDate.parse(day).minusDays(7),LocalDate.parse(day));
        quality=(Map<String,Object>)report.get("learningQuality");
        assertEquals(0,number(quality.get("questionCount")));assertEquals(50.0,decimal(((Map<?,?>)report.get("metrics")).get("averageScore")));
        assertTrue(maps(quality.get("dimensions")).stream().filter(d->"questionAccuracy".equals(d.get("key"))).allMatch(d->d.get("value")==null));
    }
    @Test void importedExternalStudentRequiresConfirmationAndNeverAltersPlatform()throws Exception {
        var preview=service.preview(teacher,List.of(csv("学生标识,学生姓名,课程,学习日期,学习分钟,进度,成绩,满分\nX-1,外部同学,Python,"+day+",20,70,16,20\nX-1,外部同学,Python,"+day+",20,70,16,20\n")),null);
        assertEquals(1,number(preview.get("rowCount")));assertEquals(1,number(preview.get("duplicateCount")));
        String importId=text(preview.get("id"));assertThrows(BusinessException.class,()->service.create(teacher,request("upload","external:X-1",importId)));
        service.confirm(teacher,importId);
        assertTrue(maps(service.options(teacher).get("students")).stream().anyMatch(s->"external:X-1".equals(s.get("id"))));
        var task=service.create(teacher,request("upload","external:X-1",importId));var completed=waitTask(teacher,text(task.get("id")));
        assertEquals("completed",completed.get("status"),text(completed.get("error")));
        Map<String,Object> metrics=(Map<String,Object>)((Map<?,?>)completed.get("report")).get("metrics");
        assertEquals(20.0,decimal(metrics.get("studyMinutes")));assertEquals(80.0,decimal(metrics.get("averageScore")));
        assertEquals(2,jdbc.queryForObject("select count(*) from lesson_progress",Integer.class));assertEquals(40,jdbc.queryForObject("select progress_percent from lesson_progress where user_id=1",Integer.class));
        assertThrows(BusinessException.class,()->service.confirm(bob,importId));
        assertThrows(BusinessException.class,()->service.create(teacher,request("combined","external:X-1",importId)));
    }

    @Test void importedAssessmentTotalsAreNotLabeledAsIndividualQuestions()throws Exception {
        var preview=service.preview(teacher,List.of(csv("学生标识,学生姓名,课程,学习日期,学习分钟,进度,成绩,满分\nX-2,外部同学,Python,"+day+",20,70,12,20\n")),null);
        service.confirm(teacher,text(preview.get("id")));
        var task=service.create(teacher,request("upload","external:X-2",text(preview.get("id"))));
        var completed=waitTask(teacher,text(task.get("id")));
        assertEquals("completed",completed.get("status"),text(completed.get("error")));
        var weak=maps(((Map<String,Object>)completed.get("report")).get("weakTopics")).get(0);
        assertEquals("assessment_average",weak.get("measurement"));
        assertEquals(1,number(weak.get("assessmentCount")));
        assertNull(weak.get("questionCount"));
        assertEquals(60.0,decimal(weak.get("accuracy")));
    }

    @Test void modelThatEchoesRawDataCannotPublishACompletedReport()throws Exception {
        doReturn(json.readTree("{\"message\":{\"content\":\"以下是分析：{\\\"metrics\\\":{\\\"courseCount\\\":2}}\"}}"))
            .when(provider).chatTurn(anyList(),anyList(),eq(false),any());
        var task=service.create(alice,request("platform",1,null));
        var failed=waitTask(alice,text(task.get("id")));
        assertEquals("failed",failed.get("status"));
        assertTrue(text(failed.get("error")).contains("分析正文"));
        assertNull(failed.get("report"));
        assertThrows(BusinessException.class,()->service.download(alice,text(task.get("id"))));
    }

    @Test void wrongCompletedCourseClaimIsRegeneratedBeforeItCanEnterTheReport()throws Exception {
        var invalid=json.readTree("{\"message\":{\"content\":\"已完成两门课程，全部课程已经学完，可直接开始进阶测试。\"}}");
        var valid=json.readTree("{\"message\":{\"content\":\"数据库课程仍需继续学习。先复习事务与索引，再通过一次新测验检查理解。\"}}");
        doReturn(invalid,valid).when(provider).chatTurn(anyList(),anyList(),eq(false),any());
        var task=service.create(alice,request("platform",1,null));
        var completed=waitTask(alice,text(task.get("id")));
        assertEquals("completed",completed.get("status"),text(completed.get("error")));
        var report=(Map<String,Object>)completed.get("report");
        assertFalse(text(report.get("diagnosis")).contains("已完成两门"));
        assertTrue(text(report.get("diagnosis")).contains("仍需继续学习"));
        verify(provider,times(4)).chatTurn(anyList(),anyList(),eq(false),any());
    }
    @Test void invalidRowsRemainPreviewAndCannotBeConfirmed(){
        var preview=service.preview(teacher,List.of(csv("学生标识,课程,学习日期,成绩\nX-2,课程,"+day+",999\n")),null);
        assertFalse((Boolean)preview.get("canConfirm"));assertFalse(((List<?>)preview.get("issues")).isEmpty());
        assertThrows(BusinessException.class,()->service.confirm(teacher,text(preview.get("id"))));
        assertThrows(BusinessException.class,()->service.preview(alice,List.of(csv("学生标识,课程,学习日期,成绩\n1,数据库,"+day+",80\n")),null));
    }
    @Test void combinedSourcesDoNotDoubleCountPlatformMinutesOrOverrideProgress()throws Exception {
        var imported=service.preview(teacher,List.of(csv("学生标识,课程,学习日期,学习分钟,进度,成绩\n1,数据库,"+day+",90,95,80\n")),null);service.confirm(teacher,text(imported.get("id")));
        var task=service.create(teacher,request("combined",1, text(imported.get("id"))));var result=waitTask(teacher,text(task.get("id")));
        assertEquals("completed",result.get("status"),text(result.get("error")));var report=(Map<String,Object>)result.get("report");var metrics=(Map<String,Object>)report.get("metrics");
        assertEquals(10.0,decimal(metrics.get("studyMinutes")));assertEquals(20.0,decimal(metrics.get("averageProgress")));assertTrue(report.get("dataNotes").toString().contains("未叠加"));
        assertEquals(1,number(metrics.get("assessmentCount")));
        assertEquals(50.0,decimal(metrics.get("averageScore")));
        assertTrue(report.get("dataNotes").toString().contains("上传表缺少试卷唯一标识"));
    }
    @Test void missingActivityIsUnknownRatherThanInventedFromPlaybackPosition(){
        jdbc.update("delete from learning_activity_daily");jdbc.update("delete from ai_practice_sessions");
        var report=data.collect(alice,obj("id",1L),null,"platform",LocalDate.parse(day).minusDays(7),LocalDate.parse(day));var metrics=(Map<?,?>)report.get("metrics");
        assertNull(metrics.get("studyMinutes"));assertNull(metrics.get("activeDays"));assertTrue(maps(report.get("weakTopics")).isEmpty());assertTrue(report.get("dataNotes").toString().contains("采集启用日"));
    }
    @Test void failedModelIsNotReportedAsSuccessAndRetryUsesFrozenEvidence()throws Exception {
        when(provider.chatTurn(anyList(),anyList(),eq(false),any())).thenThrow(new IllegalStateException("Incomplete AI response: finish_reason=length"));
        var task=service.create(alice,request("platform",1,null));var failed=waitTask(alice,text(task.get("id")));
        assertEquals("failed",failed.get("status"));assertNull(failed.get("downloadUrl"));assertNull(failed.get("report"));assertEquals("completed",maps(failed.get("steps")).get(0).get("status"));
        assertTrue(text(failed.get("error")).contains("长度限制"));
        jdbc.update("update lesson_progress set progress_percent=100,completed=1 where user_id=1");successfulModel();
        service.retry(alice,text(task.get("id")));var retried=waitTask(alice,text(task.get("id")));
        assertEquals("completed",retried.get("status"),text(retried.get("error")));assertEquals(20.0,decimal(((Map<?,?>)((Map<?,?>)retried.get("report")).get("metrics")).get("averageProgress")));
        assertEquals(1,number(retried.get("sequence")));
    }
    @Test void interruptedFinalPersistenceCanResumeWithoutRepeatingModelCalls()throws Exception {
        var task=service.create(alice,request("platform",1,null));var completed=waitTask(alice,text(task.get("id")));
        assertEquals("completed",completed.get("status"));Files.delete(service.download(alice,text(task.get("id"))));
        completed.put("status","running");store.save(completed);service.recover();
        assertEquals("failed",service.task(alice,text(task.get("id"))).get("status"));
        service.retry(alice,text(task.get("id")));var resumed=waitTask(alice,text(task.get("id")));
        assertEquals("completed",resumed.get("status"),text(resumed.get("error")));assertTrue(Files.isRegularFile(service.download(alice,text(task.get("id")))));
        verify(provider,times(3)).chatTurn(anyList(),anyList(),eq(false),any());
    }
    @Test void importCannotSilentlyAttachAnUnrelatedNameToAPlatformStudent(){
        var error=assertThrows(BusinessException.class,()->service.preview(teacher,List.of(csv(
            "学生标识,学生姓名,课程,学习日期,进度\n1,外部同名编号,数据库,"+day+",30\n")),null));
        assertTrue(error.getMessage().contains("姓名与材料不一致"));
        assertEquals(0,jdbc.queryForObject("select count(*) from monitoring_imports",Integer.class));
    }
    @Test void teacherCommentsForAnExternalStudentStayWithTheirOwningImport()throws Exception {
        var preview=service.preview(teacher,List.of(csv("学生标识,学生姓名,课程,学习日期,进度\nX-9,外部同学,Java,"+day+",30\n"),
            new MockMultipartFile("files","教师评语.txt","text/plain","应先独立说明循环条件。".getBytes(StandardCharsets.UTF_8))),"1");
        assertEquals("external:X-9",preview.get("commentsTargetId"));
        service.confirm(teacher,text(preview.get("id")));
        var otherTeacher=obj("id",4L,"role","teacher");
        assertThrows(BusinessException.class,()->service.create(otherTeacher,request("upload","external:X-9",text(preview.get("id")))));
        var task=service.create(teacher,request("upload","external:X-9",text(preview.get("id"))));
        assertEquals("completed",waitTask(teacher,text(task.get("id"))).get("status"));
    }
    @Test void asyncTaskAndRetryKeepTheSelectedModelInsteadOfTheCallersLaterSelection()throws Exception {
        List<String> selected=new java.util.concurrent.CopyOnWriteArrayList<>();
        var good=json.readTree("{\"message\":{\"content\":\"先结合实际测验复习事务一致性，再通过课时练习核对理解。\"}}");
        when(provider.chatTurn(anyList(),anyList(),eq(false),any())).thenAnswer(invocation->{
            selected.add(AiModelContext.current());
            if(selected.size()==2)throw new java.io.IOException("interrupted during planning");
            return good;
        });
        var body=request("platform",1,null);body.put("modelId","model-A");
        var task=AiModelContext.withModel("model-B",()->service.create(alice,body));
        var failed=waitTask(alice,text(task.get("id")));
        assertEquals("failed",failed.get("status"));assertEquals("model-A",failed.get("modelId"));
        AiModelContext.withModel("model-C",()->service.retry(alice,text(task.get("id"))));
        var finished=waitTask(alice,text(task.get("id")));
        assertEquals("completed",finished.get("status"),text(finished.get("error")));
        assertEquals(List.of("model-A","model-A","model-A","model-A"),selected);
        assertEquals("default",AiModelContext.current());
        assertEquals("model-A",finished.get("modelId"));
    }
    @Test void distinctPlatformCoursesWithTheSameTitleAreNeverCollapsed(){
        jdbc.update("insert into resources values(30,'数据库',3,1,'approved','active')");
        jdbc.update("insert into courses values(300,30)");
        jdbc.update("insert into course_chapters values(3000,300,'published')");
        jdbc.update("insert into course_lessons values(31,3000,'published')");
        jdbc.update("insert into lesson_progress values(1,31,80,0)");
        jdbc.update("insert into learning_records values(1,10,90)");
        var report=data.collect(alice,obj("id",1L),null,"platform",LocalDate.parse(day).minusDays(7),LocalDate.parse(day));
        var metrics=(Map<String,Object>)report.get("metrics");
        assertEquals(2,number(metrics.get("courseCount")));
        assertEquals(50.0,decimal(metrics.get("averageProgress")));
        assertEquals(Set.of(10L,30L),maps(report.get("courses")).stream().map(c->number(c.get("id"))).collect(java.util.stream.Collectors.toSet()));
    }
    @Test void historicalProgressDoesNotRecommendAnOfflineCourse(){
        jdbc.update("update resources set status=0 where id=10");
        var report=data.collect(alice,obj("id",1L),null,"platform",LocalDate.parse(day).minusDays(7),LocalDate.parse(day));
        assertEquals(1,maps(report.get("courses")).size());
        assertTrue(maps(report.get("recommendations")).stream().noneMatch(r->number(r.get("courseId"))==10));
    }
}
