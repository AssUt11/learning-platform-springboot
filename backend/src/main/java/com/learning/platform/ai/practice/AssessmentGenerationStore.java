package com.learning.platform.ai.practice;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.exception.BusinessException;
import java.util.*;
import javax.annotation.PostConstruct;
import org.springframework.context.annotation.DependsOn;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@DependsOn("practiceSchemaInitializer")
public class AssessmentGenerationStore {
    private final JdbcTemplate jdbc;private final ObjectMapper mapper;
    public AssessmentGenerationStore(JdbcTemplate jdbc,ObjectMapper mapper){this.jdbc=jdbc;this.mapper=mapper;}
    @PostConstruct public void schema(){jdbc.execute("""
        create table if not exists ai_assessment_generations (
          id varchar(36) primary key,user_id bigint not null,course_id bigint not null,
          status varchar(20) not null,active_user_id bigint null unique,state_json mediumtext not null,
          assessment_chapter_id bigint null,assessment_mode varchar(20) not null default 'adaptive',
          created_at timestamp(3) not null default current_timestamp(3),updated_at timestamp(3) not null default current_timestamp(3),
          index idx_assessment_generation_owner(user_id,course_id,created_at)
        ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci
        """);
        PracticeSchemaInitializer.ensureColumn(jdbc,"ai_assessment_generations","assessment_chapter_id","bigint null");
        PracticeSchemaInitializer.ensureColumn(jdbc,"ai_assessment_generations","assessment_mode","varchar(20) not null default 'adaptive'");
    }
    public void create(Map<String,Object> state){try{jdbc.update("insert into ai_assessment_generations(id,user_id,course_id,status,active_user_id,state_json,assessment_chapter_id,assessment_mode) values(?,?,?,'queued',?,?,?,?)",state.get("id"),state.get("userId"),state.get("courseId"),state.get("userId"),encode(state),state.get("chapterId"),state.getOrDefault("mode","adaptive"));}catch(DuplicateKeyException busy){throw new BusinessException(409,"你已有一套测试正在生成，请先等待当前任务完成。");}}
    public Map<String,Object> latest(long user,long course){return latest(user,course,new AssessmentScope(null,null));}
    public Map<String,Object> latest(long user,long course,AssessmentScope scope){return first("select state_json from ai_assessment_generations where user_id=? and course_id=? and coalesce(assessment_chapter_id,0)=? and assessment_mode=? order by created_at desc,id desc limit 1",user,course,scope.chapterKey(),scope.mode());}
    public Map<String,Object> active(long user){return first("select state_json from ai_assessment_generations where active_user_id=?",user);}
    public Map<String,Object> owned(long user,long course,String id){var state=first("select state_json from ai_assessment_generations where id=? and user_id=? and course_id=?",id,user,course);if(state==null)throw new BusinessException(404,"出题任务不存在。");return state;}
    private Map<String,Object> first(String sql,Object...args){var rows=jdbc.queryForList(sql,args);return rows.isEmpty()?null:decode(String.valueOf(rows.get(0).get("state_json")));}
    public void save(Map<String,Object> state){boolean active=Set.of("queued","running").contains(state.get("status"));try{jdbc.update("update ai_assessment_generations set status=?,active_user_id=?,state_json=?,updated_at=current_timestamp(3) where id=? and user_id=?",state.get("status"),active?state.get("userId"):null,encode(state),state.get("id"),state.get("userId"));}catch(DuplicateKeyException busy){throw new BusinessException(409,"另一套测试正在生成，请完成后再重试。");}}
    public boolean claim(Map<String,Object> state){state.put("status","running");return jdbc.update("update ai_assessment_generations set status='running',state_json=?,updated_at=current_timestamp(3) where id=? and status='queued'",encode(state),state.get("id"))==1;}
    public void recover(){for(var row:jdbc.queryForList("select state_json from ai_assessment_generations where status in ('queued','running')")){var state=decode(String.valueOf(row.get("state_json")));state.put("status","failed");state.put("error","服务重启中断了出题，已保存通过校验的题目，可继续生成剩余题目。");save(state);}}
    @Transactional public void publish(Map<String,Object> state,List<Map<String,Object>> questions){
        String id=String.valueOf(state.get("id"));
        var rows=jdbc.queryForList("select quiz_id from ai_practice_sessions where quiz_id=? and user_id=?",id,state.get("userId"));
        if(rows.isEmpty())jdbc.update("insert into ai_practice_sessions(quiz_id,user_id,course_id,lesson_id,difficulty,questions_json,provider_code,model_code,practice_scope,assessment_chapter_id,assessment_mode) values(?,?,?,?,?,?,?,?,'course',?,?)",id,state.get("userId"),state.get("courseId"),state.get("lessonId"),state.get("difficulty"),encode(questions),state.get("provider"),state.get("model"),state.get("chapterId"),state.getOrDefault("mode","adaptive"));
        state.put("status","completed");state.put("quizId",id);state.put("completedQuestions",questions.size());state.put("error",null);state.put("completedAt",java.time.Instant.now().toString());save(state);
    }
    public String encode(Object value){try{return mapper.writeValueAsString(value);}catch(Exception error){throw new BusinessException(500,"出题任务保存失败。");}}
    private Map<String,Object> decode(String value){try{return mapper.readValue(value,new TypeReference<LinkedHashMap<String,Object>>(){});}catch(Exception error){throw new BusinessException(500,"出题任务读取失败。");}}
}
