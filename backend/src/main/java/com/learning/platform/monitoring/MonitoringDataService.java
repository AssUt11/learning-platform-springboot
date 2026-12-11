package com.learning.platform.monitoring;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.*;
import com.learning.platform.exception.BusinessException;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class MonitoringDataService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    public MonitoringDataService(JdbcTemplate jdbc, ObjectMapper json) { this.jdbc=jdbc;this.json=json; }
    public List<Map<String,Object>> students(Map<String,Object> actor) {
        if ("student".equals(actor.get("role"))) return List.of(student(actor));
        return jdbc.queryForList("select distinct u.id,u.name,u.email from users u where u.role='student' and ("+
            "exists(select 1 from learning_records lr join resources r on r.id=lr.resource_id where lr.student_id=u.id and r.teacher_id=?) or "+
            "exists(select 1 from lesson_progress lp join course_lessons l on l.id=lp.lesson_id join course_chapters ch on ch.id=l.chapter_id join courses c on c.id=ch.course_id join resources r on r.id=c.legacy_resource_id where lp.user_id=u.id and r.teacher_id=?)) order by u.name,u.id limit 500",actor.get("id"),actor.get("id"));
    }
    public Map<String,Object> resolveTarget(Map<String,Object> actor, String target, Map<String,Object> imported, boolean platform) {
        if (target==null || target.isBlank()) target=String.valueOf(actor.get("id"));
        if (target.startsWith("external:")) {
            if (!"teacher".equals(actor.get("role")) || platform || imported==null) throw denied();
            final String key=target.substring(9);
            return maps(imported.get("students")).stream().filter(s->targetKey(s).equals("external:"+key)).findFirst().orElseThrow(MonitoringDataService::denied);
        }
        long id;
        try { id=Long.parseLong(target); } catch(Exception e) { throw denied(); }
        if ("student".equals(actor.get("role")) && id!=number(actor.get("id"))) throw denied();
        if ("teacher".equals(actor.get("role")) && students(actor).stream().noneMatch(s->number(s.get("id"))==id)) throw denied();
        List<Map<String,Object>> users=jdbc.queryForList("select id,name,email from users where id=? and role='student'",id);
        if (users.isEmpty()) throw denied();
        return users.get(0);
    }
    public List<Map<String,Object>> importStudents(Map<String,Object> actor,List<Map<String,Object>> rows,String requestedTarget) {
        LinkedHashMap<String,Map<String,Object>> result=new LinkedHashMap<>();
        for (Map<String,Object> row:rows) {
            String key=text(row.get("studentKey"));
            long numericId;try{numericId=Long.parseLong(key);}catch(NumberFormatException e){numericId=-1;}
            List<Map<String,Object>> matched=jdbc.queryForList("select id,name,email from users where role='student' and (id=? or email=?)",numericId,key);
            Map<String,Object> candidate;
            if (!matched.isEmpty()) {
                candidate=resolveTarget(actor,String.valueOf(matched.get(0).get("id")),null,false);
                if (Boolean.TRUE.equals(row.get("studentNameProvided")) && !text(candidate.get("name")).equals(text(row.get("studentName")))) {
                    throw new BusinessException(400,"学生标识“"+key+"”对应的姓名与材料不一致，请核对平台 ID 或使用学生邮箱重新上传。");
                }
            } else {
                if (!"teacher".equals(actor.get("role"))) throw new BusinessException(403,"学生账号只能上传标识与本人一致的补充材料。");
                candidate=obj("id","external:"+key,"name",row.get("studentName"),"email","","external",true);
            }
            row.put("targetId",targetKey(candidate));
            result.putIfAbsent(targetKey(candidate),candidate);
        }
        if (rows.isEmpty()) {
            Map<String,Object> candidate=resolveTarget(actor,requestedTarget,null,false);
            result.put(targetKey(candidate),candidate);
        }
        return new ArrayList<>(result.values());
    }
    public Map<String,Object> collect(Map<String,Object> actor,Map<String,Object> target,Map<String,Object> imported,String source,LocalDate from,LocalDate to) {
        boolean platform=!"upload".equals(source);
        String targetId=targetKey(target);
        boolean teacher="teacher".equals(actor.get("role"));
        long userId=number(target.get("id"));
        String scope=teacher?" and r.teacher_id="+number(actor.get("id")):"";
        LinkedHashMap<String,Map<String,Object>> courses=new LinkedHashMap<>();
        TreeMap<String,Map<String,Object>> days=new TreeMap<>();
        LinkedHashMap<String,List<Double>> topicScores=new LinkedHashMap<>();
        LinkedHashMap<String,List<Double>> uploadedScores=new LinkedHashMap<>();
        List<Double> allScores=new ArrayList<>();
        List<String> notes=new ArrayList<>();
        Set<String> platformActivityDates=new HashSet<>();
        Set<String> platformAssessmentKeys=new HashSet<>();
        Set<String> qualityActiveDates=new HashSet<>();
        Map<String,List<Double>> qualityTopicScores=new LinkedHashMap<>();
        Map<String,Set<Long>> topicCourseIds=new LinkedHashMap<>();
        int questionCount=0,answeredCount=0,correctCount=0;
        LocalDate trackingStart=null;
        if (platform) {
            var rows=jdbc.queryForList("select r.id,r.title,count(l.id) totalLessons,sum(coalesce(lp.completed,0)) completedLessons,avg(coalesce(lp.progress_percent,0)) progressPercent "+
                "from resources r join courses c on c.legacy_resource_id=r.id join course_chapters ch on ch.course_id=c.id and ch.status='published' "+
                "join course_lessons l on l.chapter_id=ch.id and l.status='published' left join lesson_progress lp on lp.lesson_id=l.id and lp.user_id=? "+
                "where exists(select 1 from lesson_progress px join course_lessons lx on lx.id=px.lesson_id join course_chapters cx on cx.id=lx.chapter_id where px.user_id=? and cx.course_id=c.id)"+scope+" group by r.id,r.title order by r.id",userId,userId);
            for (var row:rows) courses.put("platform:"+row.get("id"),obj("id",row.get("id"),"title",row.get("title"),"progressPercent",round(decimal(row.get("progressPercent"))),"completedLessons",number(row.get("completedLessons")),"totalLessons",number(row.get("totalLessons")),"source","platform"));
            var legacy=jdbc.queryForList("select r.id,r.title,max(lr.progress) progressPercent from learning_records lr join resources r on r.id=lr.resource_id where lr.student_id=?"+scope+" group by r.id,r.title",userId);
            for(var row:legacy)courses.putIfAbsent("platform:"+row.get("id"),obj("id",row.get("id"),"title",row.get("title"),"progressPercent",decimal(row.get("progressPercent")),"completedLessons",null,"totalLessons",null,"source","platform"));
            try {
                var activity=jdbc.queryForList("select d.activity_date,sum(d.active_seconds) seconds,sum(d.event_count) events from learning_activity_daily d join course_lessons l on l.id=d.lesson_id join course_chapters ch on ch.id=l.chapter_id join courses c on c.id=ch.course_id join resources r on r.id=c.legacy_resource_id where d.user_id=? and d.activity_date>=? and d.activity_date<=?"+scope+" group by d.activity_date order by d.activity_date",userId,from,to);
                for (var row:activity) {
                    var day=day(days,row.get("activity_date").toString());
                    double seconds=decimal(row.get("seconds"));
                    day.put("minutes",seconds>0?round(seconds/60.0):null);day.put("events",number(row.get("events")));platformActivityDates.add(row.get("activity_date").toString());
                    if(seconds>0||number(row.get("events"))>0) qualityActiveDates.add(row.get("activity_date").toString());
                }
                var tracking=jdbc.queryForList("select started_at from learning_activity_metadata where track_key='lesson-activity-v1'");
                if(!tracking.isEmpty()) trackingStart=LocalDate.parse(text(tracking.get(0).get("started_at")).substring(0,10));
                if(!tracking.isEmpty()&&from.isBefore(java.sql.Timestamp.valueOf(tracking.get(0).get("started_at").toString()).toLocalDateTime().toLocalDate()))notes.add("所选周期早于每日活动采集启用日 "+text(tracking.get(0).get("started_at")).substring(0,10)+"，早期时长和活动天数不完整。");
                notes.add("平台活跃天数统计有学习活动或有效测验提交的日期；活跃分钟仅统计每日活动采集启用后可见学习页面汇报的时间。历史累计进度不能还原每日时长，采集前的日期不补零。");
            } catch (org.springframework.dao.DataAccessException unavailable) { notes.add("平台每日活动记录尚未启用，学习天数和时长暂无完整数据。"); }
            var quizzes=jdbc.queryForList("select p.course_id courseId,p.questions_json,p.answers_json,p.score,p.submitted_at,r.title from ai_practice_sessions p join resources r on r.id=p.course_id where p.user_id=? and p.submitted_at>=? and p.submitted_at<?"+scope+" order by p.submitted_at desc,p.id desc limit 300",userId,from.atStartOfDay(),to.plusDays(1).atStartOfDay());
            if(quizzes.size()==300) notes.add("本报告最多分析所选周期内最近 300 次有效测验提交，测验次数与趋势可能未覆盖该周期全部记录。");
            for(var quiz:quizzes) {
                boolean validScore=quiz.get("score") instanceof Number && Double.isFinite(decimal(quiz.get("score"))) && decimal(quiz.get("score"))>=0 && decimal(quiz.get("score"))<=100;
                if(validScore) {
                    platformAssessmentKeys.add(text(quiz.get("submitted_at")).substring(0,10)+"\u0000"+text(quiz.get("title")));
                    allScores.add(decimal(quiz.get("score")));
                }
                qualityActiveDates.add(text(quiz.get("submitted_at")).substring(0,10));
                var day=day(days,text(quiz.get("submitted_at")).substring(0,10));
                day.put("events",number(day.get("events"))+1);
                if(validScore) score(day,decimal(quiz.get("score")));
                try {
                    JsonNode questions=json.readTree(text(quiz.get("questions_json"))),answers=json.readTree(text(quiz.get("answers_json")));
                    if(questions==null||!questions.isArray()||answers==null||!answers.isArray()) throw new IllegalArgumentException("Missing item evidence");
                    for(int i=0;i<questions.size();i++) {
                        JsonNode q=questions.get(i);
                        String title=q.path("sourceLessonTitle").asText(text(quiz.get("title")));
                        if(!q.path("answer").isIntegralNumber()||q.path("answer").asInt()<0||q.path("answer").asInt()>3) continue;
                        boolean answered=answers.has(i)&&answers.get(i).isIntegralNumber()&&answers.get(i).asInt()>=0&&answers.get(i).asInt()<=3;
                        boolean correct=answered&&answers.get(i).asInt()==q.path("answer").asInt();
                        questionCount++;if(answered)answeredCount++;if(correct)correctCount++;
                        topicScores.computeIfAbsent(title,k->new ArrayList<>()).add(correct?100.0:0.0);
                        topicCourseIds.computeIfAbsent(title,k->new LinkedHashSet<>()).add(number(quiz.get("courseId")));
                        String sourceTitle=q.path("sourceLessonTitle").asText("").trim();
                        if(!sourceTitle.isEmpty()) qualityTopicScores.computeIfAbsent(sourceTitle,k->new ArrayList<>()).add(correct?100.0:0.0);
                    }
                }catch(Exception ignored){notes.add("部分历史测验缺少逐题资料，已保留总成绩，不推断薄弱知识点。");}
            }
            notes.add("课程进度是分析时的累计快照，统计范围为已产生学习记录的课程；成绩趋势只包含所选周期内已提交的测验，进度不代表知识掌握度。");
        }
        Set<String> importedDates=new HashSet<>();
        if (imported!=null && !"platform".equals(source)) {
            // Course titles are matched exactly only within this authorized student's snapshot.
            Map<String,Map<String,Object>> latest=new LinkedHashMap<>();
            for(var row:maps(imported.get("rows"))) {
                if(!targetId.equals(text(row.get("targetId"))))continue;
                LocalDate date=LocalDate.parse(text(row.get("date")));
                if(date.isBefore(from)||date.isAfter(to))continue;
                String key=date.toString();importedDates.add(key);
                var day=day(days,key);
                if(row.get("minutes")!=null) {
                    // When sources overlap on a date, keep platform minutes and flag the conflict.
                    if(platformActivityDates.contains(key)) notes.add(key+" 同时存在平台和教师时长，保留平台时长，上传时长未叠加以避免重复统计。");
                    else day.put("minutes",round(decimal(day.get("minutes"))+decimal(row.get("minutes"))));
                }
                day.put("events",number(day.get("events"))+1);
                if(row.get("score")!=null){
                    if(platformAssessmentKeys.contains(key+"\u0000"+text(row.get("courseTitle")))) {
                        notes.add(key+" 的“"+text(row.get("courseTitle"))+"”同时有平台和上传成绩，保留平台成绩；上传表缺少试卷唯一标识，未叠加以避免重复统计。");
                    } else {
                        allScores.add(decimal(row.get("score")));score(day,decimal(row.get("score")));uploadedScores.computeIfAbsent(text(row.get("courseTitle")),k->new ArrayList<>()).add(decimal(row.get("score")));
                    }
                }
                String title=text(row.get("courseTitle"));
                if(row.get("progress")!=null && (!latest.containsKey(title)||text(latest.get(title).get("date")).compareTo(key)<=0))latest.put(title,row);
            }
            for(var item:latest.entrySet()) {
                String title=item.getKey();var row=item.getValue();
                long matches=courses.values().stream().filter(c->title.equals(text(c.get("title")))).count();
                if(matches>0) notes.add("“"+title+"”同时有两种进度，报告保留平台累计进度；上传明细单独留在来源快照中。"+(matches>1?"平台有多门同名课程，未凭名称将它们合并。":""));
                else courses.put("upload:"+title,obj("id",null,"title",title,"progressPercent",row.get("progress"),"completedLessons",null,"totalLessons",null,"source","upload"));
            }
            notes.add("上传数据经预览确认后仅用于本次分析，不改写平台进度；上传成绩按满分归一化为百分制。补充材料由上传者提供，不作为自动计分结果或独立证据。");
        }
        List<Map<String,Object>> trend=new ArrayList<>();
        for(var day:days.values()){long n=number(day.remove("scoreCount"));double sum=decimal(day.remove("scoreSum"));day.put("score",n==0?null:round(sum/n));trend.add(day);}
        long completed=courses.values().stream().filter(c->decimal(c.get("progressPercent"))>=100).count();
        long ongoing=courses.values().stream().filter(c->decimal(c.get("progressPercent"))>0&&decimal(c.get("progressPercent"))<100).count();
        double average=courses.values().stream().mapToDouble(c->decimal(c.get("progressPercent"))).average().orElse(0);
        long activeDays=days.values().stream().filter(d->number(d.get("events"))>0).count();
        Double minutes=trend.stream().anyMatch(d->d.get("minutes")!=null)?round(trend.stream().mapToDouble(d->decimal(d.get("minutes"))).sum()):null;
        List<Map<String,Object>> weak=new ArrayList<>();
        for(var entry:topicScores.entrySet()){double accuracy=entry.getValue().stream().mapToDouble(Double::doubleValue).average().orElse(0);if(accuracy<80)weak.add(obj("title",entry.getKey(),"accuracy",round(accuracy),"questionCount",entry.getValue().size(),"measurement","question_accuracy","reason","所选周期内答对 "+entry.getValue().stream().filter(value->value==100).count()+"/"+entry.getValue().size()+" 题（"+round(accuracy)+"%），建议复习相关讲义后重做针对性题目。"));}
        for(var entry:uploadedScores.entrySet()){double averageScore=entry.getValue().stream().mapToDouble(Double::doubleValue).average().orElse(0);if(averageScore<80)weak.add(obj("title",entry.getKey(),"accuracy",round(averageScore),"questionCount",null,"assessmentCount",entry.getValue().size(),"measurement","assessment_average","reason","上传测验的平均得分低于满分的 80%，建议与教师核对具体错题；材料未提供逐题作答。"));}
        weak.sort(Comparator.comparingDouble(w->decimal(w.get("accuracy"))));
        Map<String,Object> metrics=obj("courseCount",courses.size(),"completedCourses",completed,"averageProgress",round(average),"activeDays",activeDays==0&&platform&&importedDates.isEmpty()?null:activeDays,"studyMinutes",minutes,"assessmentCount",allScores.size(),"averageScore",allScores.isEmpty()?null:round(allScores.stream().mapToDouble(Double::doubleValue).average().orElse(0)));
        List<Map<String,Object>> recommend=new ArrayList<>();
        List<Map<String,Object>> resources=platform?jdbc.queryForList("select r.id,r.title from resources r where r.status=1 and r.review_status='approved' and r.lifecycle_status='active'"+scope+" order by r.id"):List.of();
        Set<Long> availableIds=new HashSet<>();for(var resource:resources)availableIds.add(number(resource.get("id")));
        for(var topic:weak) for(long courseId:topicCourseIds.getOrDefault(text(topic.get("title")),Set.of())) {
            var resource=resources.stream().filter(row->number(row.get("id"))==courseId).findFirst().orElse(null);
            if(resource!=null&&recommend.size()<3) recommend.add(obj("title",resource.get("title"),"reason","优先复习“"+topic.get("title")+"”：相关题目正确率 "+topic.get("accuracy")+"%。复习后做针对性测验，核对每道错题的原因。","courseId",courseId));
        }
        for(var c:courses.values())if(decimal(c.get("progressPercent"))<100&&recommend.size()<5&&(c.get("id")==null||availableIds.contains(number(c.get("id"))))&&recommend.stream().noneMatch(item->Objects.equals(item.get("courseId"),c.get("id"))))recommend.add(obj("title",c.get("title"),"reason","结合当前学习内容安排练习，再通过测验核对理解。","courseId",c.get("id")));
        boolean unrelatedComments=imported!=null&&!text(imported.get("commentsTargetId")).isBlank()&&!targetId.equals(text(imported.get("commentsTargetId")));
        String comments=imported==null||unrelatedComments?"":text(imported.get("comments"));
        Integer observedDays=null,activeObservedDays=null;
        if(platform&&trackingStart!=null) {
            LocalDate observationStart=from.isAfter(trackingStart)?from:trackingStart;
            observedDays=to.isBefore(observationStart)?0:(int)java.time.temporal.ChronoUnit.DAYS.between(observationStart,to)+1;
            activeObservedDays=(int)qualityActiveDates.stream().map(LocalDate::parse).filter(date->!date.isBefore(observationStart)&&!date.isAfter(to)).count();
        }
        var quality=MonitoringLearningQuality.calculate(allScores,questionCount,answeredCount,correctCount,qualityTopicScores,observedDays,activeObservedDays);
        return obj("summary","已整理 "+courses.size()+" 门课程、"+allScores.size()+" 次有效测验。","metrics",metrics,"learningQuality",quality,"courses",new ArrayList<>(courses.values()),"trend",trend,"completion",List.of(obj("name","已完成","value",completed),obj("name","学习中","value",ongoing),obj("name","未开始","value",courses.size()-completed-ongoing)),"weakTopics",weak,"recommendations",recommend,"dataNotes",new ArrayList<>(new LinkedHashSet<>(notes)),"teacherComments",comments,"diagnosis","","plan","","conclusion","");
    }
    private static Map<String,Object> day(Map<String,Map<String,Object>> days,String key) { return days.computeIfAbsent(key,k->obj("date",key,"minutes",null,"score",null,"events",0,"scoreCount",0,"scoreSum",0)); }
    private static void score(Map<String,Object> day,double value){day.put("scoreCount",number(day.get("scoreCount"))+1);day.put("scoreSum",decimal(day.get("scoreSum"))+value);}
    private static Map<String,Object> student(Map<String,Object> u){return obj("id",u.get("id"),"name",u.get("name"),"email",u.get("email"),"external",false);}
    static String targetKey(Map<String,Object> target){return String.valueOf(target.get("id"));}
    static BusinessException denied(){return new BusinessException(403,"只能分析本人或有权限的学生学习资料。");}
    static String text(Object value){return value==null?"":String.valueOf(value);}
    static long number(Object value){return value instanceof Number n?n.longValue():0;}
    static double decimal(Object value){return value instanceof Number n?n.doubleValue():0;}
    static double round(double value){return Math.round(value*10)/10.0;}
    @SuppressWarnings("unchecked") static List<Map<String,Object>> maps(Object value){return value instanceof List<?> list?(List<Map<String,Object>>)list:List.of();}
    static Map<String,Object> obj(Object... values){Map<String,Object> result=new LinkedHashMap<>();for(int i=0;i<values.length;i+=2)result.put(String.valueOf(values[i]),values[i+1]);return result;}
}
