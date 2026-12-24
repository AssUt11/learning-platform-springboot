package com.learning.platform.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learning.platform.ai.application.AiUserRateLimiter;
import com.learning.platform.ai.application.LearningAgentAiService;
import com.learning.platform.ai.domain.LearningAgentResult;
import com.learning.platform.exception.BusinessException;
import com.learning.platform.pattern.RecommendationContext;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LearningPlanningService {

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final CatalogService catalog;
    private final LearningAgentAiService ai;
    private final StudentLearningPathService paths;
    private final AdaptiveLearningService adaptive;
    private final AiUserRateLimiter limiter;
    private final Set<Long> generating = ConcurrentHashMap.newKeySet();
    private GuidedLearningRouteService guidedRoutes;

    @org.springframework.beans.factory.annotation.Autowired
    public void setGuidedRoutes(GuidedLearningRouteService guidedRoutes) { this.guidedRoutes = guidedRoutes; }

    public LearningPlanningService(
        JdbcTemplate jdbc,
        ObjectMapper mapper,
        CatalogService catalog,
        LearningAgentAiService ai,
        StudentLearningPathService paths,
        AdaptiveLearningService adaptive,
        AiUserRateLimiter limiter
    ) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.catalog = catalog;
        this.ai = ai;
        this.paths = paths;
        this.adaptive = adaptive;
        this.limiter = limiter;
    }

    public Map<String, Object> profile(long userId) {
        List<Map<String, Object>> rows = jdbc.queryForList(
            "select * from student_learning_profiles where user_id=?",
            userId
        );
        Map<String, Object> result = new LinkedHashMap<>();
        Map<String, Object> row = rows.isEmpty() ? Map.of() : rows.get(0);
        Map<String, Object> answers = row.isEmpty()
            ? new LinkedHashMap<>()
            : decode(String.valueOf(row.get("answers_json")));
        if (row.isEmpty()) {
            List<Map<String, Object>> preferences = jdbc.queryForList(
                "select subject from student_preferences where student_id=? order by id limit 1",
                userId
            );
            if (!preferences.isEmpty()) answers.put("subject", preferences.get(0).get("subject"));
        }
        String status = Objects.toString(row.get("status"), "draft");
        Object pathId = row.get("active_path_id");
        result.put("answers", answers);
        result.put("status", status);
        result.put("version", number(row.get("version")));
        result.put("activePathId", pathId);
        result.put("needsPlanning", "draft".equals(status) && pathId == null);
        result.put("generating", generating.contains(userId));
        if (!row.isEmpty()) {
            List<Map<String, Object>> previews = jdbc.queryForList(
                "select preview_id,result_json from learning_plan_previews where user_id=? and profile_version=? order by created_at desc,preview_id desc limit 1",
                userId,
                row.get("version")
            );
            if (!previews.isEmpty() && !Objects.equals(pathId, previews.get(0).get("preview_id"))) result.put(
                "preview",
                previewView(
                    String.valueOf(previews.get(0).get("preview_id")),
                    decode(String.valueOf(previews.get(0).get("result_json")))
                )
            );
        }
        return result;
    }

    @Transactional
    public Map<String, Object> save(long userId, Map<String, Object> body) {
        Map<String, Object> answers = validate(body, false);
        jdbc.update(
            "insert into student_learning_profiles(user_id,answers_json) values(?,?) on duplicate key update answers_json=values(answers_json),version=version+1",
            userId,
            encode(answers)
        );
        return profile(userId);
    }

    public Map<String, Object> studyIntent(long userId) {
        List<Map<String, Object>> rows = jdbc.queryForList(
            "select answers_json from student_learning_profiles where user_id=?",
            userId
        );
        return rows.isEmpty() ? Map.of() : decode(String.valueOf(rows.get(0).get("answers_json")));
    }

    @Transactional
    public Map<String, Object> defer(long userId) {
        jdbc.update(
            "insert into student_learning_profiles(user_id,answers_json,status) values(?,'{}','deferred') on duplicate key update status=case when active_path_id is null then 'deferred' else status end",
            userId
        );
        return profile(userId);
    }

    public Map<String, Object> preview(Map<String, Object> user, int expectedVersion) {
        long userId = ((Number) user.get("id")).longValue();
        if (!generating.add(userId)) throw new BusinessException(
            409,
            "学习路径正在生成，请稍候查看结果。"
        );
        try {
            if (!limiter.tryAcquire(userId)) throw new BusinessException(
                429,
                "规划请求较多，请稍后再试。"
            );
            Map<String, Object> profile = profile(userId);
            if (number(profile.get("version")) != expectedVersion) throw new BusinessException(
                409,
                "回答已更新，请确认最新回答后重新生成。"
            );
            @SuppressWarnings("unchecked")
            Map<String, Object> answers = validate(
                (Map<String, Object>) profile.get("answers"),
                true
            );
            String subject = String.valueOf(answers.get("subject"));
            var candidates = routeCandidates(searchFor(userId), subject, Objects.toString(answers.get("purpose"), ""));
            if (candidates.isEmpty()) throw new BusinessException(409, "该方向暂无匹配的已发布课程，请调整学习方向或选择经典路线。");
            List<Map<String, Object>> selected = new ArrayList<>();
            // Keep candidates from each stage within the model's eight-course evidence budget.
            for (int index = 0; index < 3; index++) for (String stage : LearningStages.CODES) {
                int rank = index;
                candidates
                    .stream()
                    .filter((course) -> stage.equals(course.get("learningStage")))
                    .skip(rank)
                    .findFirst()
                    .ifPresent((course) -> {
                        if (selected.size() < 8) selected.add(course);
                    });
            }
            RecommendationContext context = new RecommendationContext.Builder()
                .studentId(userId)
                .studentName(String.valueOf(user.get("name")))
                .subject(subject)
                .studyIntent(answers)
                .resources(selected)
                .learningEvidence(adaptive.evidence(userId))
                .weakNodes(List.of())
                .recentRecords(List.of())
                .favoriteResources(List.of())
                .build();
            String id = UUID.randomUUID().toString();
            LearningAgentResult generated = ai.execute("path", context, id);
            if (
                number(profile(userId).get("version")) != expectedVersion
            ) throw new BusinessException(409, "生成期间回答已更新，请按最新回答重新生成。");
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("path", generated.getLearningPath());
            result.put("content", generated.getContent());
            result.put("toolsUsed", generated.getToolsUsed());
            result.put("sources", generated.getSources());
            result.put("graphUsed", generated.isGraphUsed());
            result.put("provider", ai.providerCode());
            result.put("model", ai.modelCode());
            jdbc.update(
                "insert into learning_plan_previews(preview_id,user_id,profile_version,result_json) values(?,?,?,?)",
                id,
                userId,
                expectedVersion,
                encode(result)
            );
            return previewView(id, result);
        } finally {
            generating.remove(userId);
        }
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> adopt(long userId, String previewId) {
        if (previewId == null || previewId.length() > 64) throw new BusinessException(
            400,
            "请先生成并选择学习路径。"
        );
        List<Map<String, Object>> profiles = jdbc.queryForList(
            "select * from student_learning_profiles where user_id=? for update",
            userId
        );
        List<Map<String, Object>> previews = jdbc.queryForList(
            "select * from learning_plan_previews where preview_id=? and user_id=?",
            previewId,
            userId
        );
        if (profiles.isEmpty() || previews.isEmpty()) throw new BusinessException(
            404,
            "学习路径预览不存在。"
        );
        Map<String, Object> profile = profiles.get(0),
            preview = previews.get(0);
        if (previewId.equals(profile.get("active_path_id"))) return paths.get(userId, previewId);
        if (
            number(profile.get("version")) != number(preview.get("profile_version"))
        ) throw new BusinessException(409, "回答已变更，请重新生成路径后采用。");
        Map<String, Object> data = decode(String.valueOf(preview.get("result_json")));
        var path = new LinkedHashMap<>((Map<String, Object>) data.get("path"));
        var answers = decode(String.valueOf(profile.get("answers_json")));
        path.put("studyIntent", answers);
        for (Map<String, Object> node : (List<Map<String, Object>>) path.get("nodes")) {
            if (node.get("courseId") instanceof Number) catalog.courseDetail(
                Map.of("id", userId, "role", "student"),
                userId,
                ((Number) node.get("courseId")).longValue()
            );
        }
        LearningAgentResult result = new LearningAgentResult(
            previewId,
            String.valueOf(data.get("content")),
            (List<String>) data.get("toolsUsed"),
            (List<String>) data.get("sources"),
            Boolean.TRUE.equals(data.get("graphUsed")),
            path
        );
        Map<String, Object> saved = paths.save(userId, result);
        jdbc.update(
            "update student_learning_profiles set status='completed',active_path_id=? where user_id=?",
            previewId,
            userId
        );
        updatePreference(userId, answers.get("subject"));
        return saved;
    }

    private void updatePreference(long userId, Object subject) {
        if (!(subject instanceof String text) || text.isBlank()) return;
        jdbc.update("delete from student_preferences where student_id=?", userId);
        jdbc.update(
            "insert into student_preferences(student_id,subject) values(?,?)",
            userId,
            subject
        );
    }

    public Map<String, Object> current(long userId) {
        Map<String, Object> profile = profile(userId);
        Object id = profile.get("activePathId");
        Map<String, Object> result = new LinkedHashMap<>();
        var answers = (Map<?, ?>) profile.get("answers");
        String subject = Objects.toString(answers.get("subject"), "");
        Map<String, Object> path = id == null
            ? guidedRoutes == null ? Map.of("available", false) : guidedRoutes.route(userId, subject)
            : paths.get(userId, String.valueOf(id));
        // The planner may contain an unfinished draft for a different direction.
        if (path.get("studyIntent") instanceof Map<?, ?> intent) {
            profile.put("answers", intent);
            subject = Objects.toString(intent.get("subject"), "");
        }
        profile.remove("preview");
        result.put("profile", profile);
        result.put("path", path);
        result.put("paths", paths.history(userId));
        result.put("relatedCourses", guidedRoutes == null ? List.of() : guidedRoutes.additions(subject, path));
        return result;
    }


    private record ClassicRoute(String id, String title, String subject, String purpose, String detail) {}
    private static final List<ClassicRoute> CLASSIC_ROUTES = List.of(
        new ClassicRoute("java-backend", "Java 后端开发", "Java", "后端开发", "从语言基础、面向对象到服务端项目。"),
        new ClassicRoute("python-data", "Python 数据分析", "Python", "数据分析", "从语法和数据处理到分析与可视化。"),
        new ClassicRoute("python-backend", "Python 后端开发", "Python", "后端开发", "学习 Python 语法、数据库和服务端开发基础。"),
        new ClassicRoute("web-frontend", "Web 前端开发", "前端开发", "前端开发", "从页面布局、JavaScript 到组件应用。"),
        new ClassicRoute("mobile", "移动应用开发", "移动开发", "移动开发", "了解原生应用、跨平台开发与小程序。")
    );

    public List<Map<String, Object>> classicRoutes(long userId) {
        var search = searchFor(userId);
        return CLASSIC_ROUTES.stream().map(route -> {
            var courses = classicCourses(search, route);
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", route.id()); item.put("title", route.title()); item.put("subject", route.subject());
            item.put("purpose", route.purpose()); item.put("description", route.detail());
            item.put("audience", "希望系统学习" + route.subject() + "，并向" + route.purpose() + "方向发展的学生");
            item.put("goal", route.detail());
            item.put("available", !courses.isEmpty()); item.put("stepCount", courses.size());
            item.put("courses", courses.stream().map(course -> {
                var step = new LinkedHashMap<String, Object>();
                step.put("id", course.get("id")); step.put("title", course.get("title"));
                step.put("learningStage", course.getOrDefault("learningStage", "foundation"));
                step.put("estimatedMinutes", course.getOrDefault("minutes", 0));
                return step;
            }).toList());
            if (courses.isEmpty()) item.put("notice", "该方向暂未发布足够课程，可先选择其他路线。");
            return item;
        }).toList();
    }

    // Cache only within one request. Both Python routes share the same validated catalogue.
    private Function<String, List<Map<String, Object>>> searchFor(long userId) {
        var cache = new HashMap<String, List<Map<String, Object>>>();
        return subject -> cache.computeIfAbsent(subject, keyword ->
            catalog.courses(userId, keyword, null, null, null, null, 1, 50).getList());
    }

    private static List<Map<String, Object>> routeCandidates(
        Function<String, List<Map<String, Object>>> search, String subject, String purpose
    ) {
        var candidates = new ArrayList<Map<String, Object>>();
        for (var course : search.apply(subject)) {
            String discipline = Objects.toString(course.get("subject"), subject).toLowerCase(Locale.ROOT);
            String title = Objects.toString(course.get("title"), "");
            boolean matches = switch (subject.toLowerCase(Locale.ROOT)) {
                case "java" -> discipline.equals("java");
                case "python" -> discipline.equals("python") && matchesPythonPurpose(title, purpose);
                case "前端开发" -> Set.of("前端开发", "html", "css", "javascript", "typescript", "react", "vue").contains(discipline);
                case "移动开发" -> Set.of("android", "ios", "移动开发", "移动与物联网", "flutter", "鸿蒙").contains(discipline);
                default -> true;
            };
            if (matches) candidates.add(course);
        }
        if (candidates.isEmpty()) return List.of();
        if (subject.equalsIgnoreCase("Python") && purpose.equals("后端开发")) {
            // Database and service fundamentals can accompany Python, never stand in for it.
            for (String skill : List.of("数据库", "微服务")) search.apply(skill).stream()
                .filter(course -> skill.equals(course.get("subject")))
                .filter(course -> !String.valueOf(course.get("title")).matches(".*(数据分析|【功能演示】).*"))
                .min(Comparator.comparingInt(course -> LearningStages.CODES.indexOf(course.get("learningStage"))))
                .ifPresent(candidates::add);
        }
        if (candidates.stream().anyMatch(course -> !String.valueOf(course.get("title")).contains("【功能演示】")))
            candidates.removeIf(course -> String.valueOf(course.get("title")).contains("【功能演示】"));
        candidates.sort(Comparator.comparingInt(course -> classicCourseOrder(String.valueOf(course.get("title")))));
        return candidates;
    }

    private static boolean matchesPythonPurpose(String title, String purpose) {
        boolean services = title.matches("(?is).*(后端|接口|Django|Flask|FastAPI).*");
        boolean analysis = title.matches("(?is).*(数据处理|数据分析|可视化|Pandas|NumPy).*");
        boolean scripts = title.matches(".*(自动化|脚本).*");
        return switch (purpose) {
            case "后端开发" -> services || (!analysis && !scripts);
            case "数据分析" -> analysis || (!services && !scripts);
            case "自动化脚本" -> scripts || (!services && !analysis);
            default -> true;
        };
    }

    private static List<Map<String, Object>> classicCourses(
        Function<String, List<Map<String, Object>>> search, ClassicRoute route
    ) {
        var candidates = routeCandidates(search, route.subject(), route.purpose());
        if ("python-backend".equals(route.id()) && candidates.stream().noneMatch(course ->
            "微服务".equals(course.get("subject")) || String.valueOf(course.get("title")).matches("(?is).*(后端|接口|Django|Flask|FastAPI).*"))) return List.of();
        var selected = new ArrayList<Map<String, Object>>();
        for (String stage : LearningStages.CODES) {
            candidates.stream().filter(course -> stage.equals(course.getOrDefault("learningStage", "foundation")))
                .limit(stage.equals("advanced") ? 2 : 3).forEach(selected::add);
        }
        return selected;
    }

    private static int classicCourseOrder(String title) {
        if (title.matches("(?is).*(语法|开发环境|HTML|导学).*")) return 0;
        if (title.matches("(?is).*(面向对象|DOM|自动化).*")) return 1;
        if (title.matches("(?is).*(集合|数据处理|组件).*")) return 2;
        return 3;
    }

    @Transactional
    public Map<String, Object> adoptClassic(long userId, String templateId) {
        var route = CLASSIC_ROUTES.stream().filter(item -> item.id().equals(templateId)).findFirst()
            .orElseThrow(() -> new BusinessException(404, "经典路线不存在。"));
        var courses = classicCourses(searchFor(userId), route);
        if (courses.isEmpty()) throw new BusinessException(409, "该方向暂时没有可学习的已发布课程。");
        var answers = new LinkedHashMap<String, Object>(Map.of("subject", route.subject(), "purpose", route.purpose(),
            "background", "none", "goal", "project", "targetStage", "auto", "dailyMinutes", 60));
        var profile = save(userId, answers);
        String id = UUID.randomUUID().toString();
        var nodes = new ArrayList<Map<String, Object>>();
        var edges = new ArrayList<Map<String, Object>>();
        for (var course : courses) {
            String nodeId = id + "-step-" + (nodes.size() + 1);
            var node = new LinkedHashMap<String, Object>();
            node.put("id", nodeId); node.put("order", nodes.size() + 1); node.put("courseId", course.get("id"));
            node.put("title", course.get("title")); node.put("subject", course.getOrDefault("subject", route.subject()));
            node.put("stage", course.getOrDefault("learningStage", "foundation"));
            node.put("goal", "完成对应章节的学习、测验与错题巩固。");
            node.put("completionCriteria", "依据课时学习和测验记录更新状态。");
            if (course.get("minutes") instanceof Number minutes && minutes.intValue() > 0) node.put("estimatedMinutes", minutes);
            if (!nodes.isEmpty()) edges.add(Map.of("source", nodes.get(nodes.size() - 1).get("id"), "target", nodeId, "relation", "suggested_order"));
            nodes.add(node);
        }
        var path = new LinkedHashMap<String, Object>();
        path.put("title", route.title() + "学习路线"); path.put("summary", route.detail());
        path.put("kind", "classic"); path.put("templateId", route.id()); path.put("nodes", nodes); path.put("edges", edges);
        var data = new LinkedHashMap<String, Object>();
        data.put("path", path); data.put("content", "从已发布课程中采用经典学习路线。");
        data.put("toolsUsed", List.of("课程目录")); data.put("sources", courses.stream().map(course -> String.valueOf(course.get("title"))).toList());
        data.put("graphUsed", false);
        jdbc.update("insert into learning_plan_previews(preview_id,user_id,profile_version,result_json) values(?,?,?,?)",
            id, userId, profile.get("version"), encode(data));
        return adopt(userId, id);
    }

    @Transactional
    public Map<String, Object> activate(long userId, String pathId) {
        if (pathId == null || pathId.length() > 64) throw new BusinessException(400, "请选择有效的学习路线。");
        var path = paths.get(userId, pathId);
        var answers = path.get("studyIntent") instanceof Map<?, ?> intent ? intent : studyIntent(userId);
        jdbc.update("insert into student_learning_profiles(user_id,answers_json,status,active_path_id) values(?,?,'completed',?) " +
            "on duplicate key update answers_json=values(answers_json),status='completed',active_path_id=values(active_path_id),version=version+1",
            userId, encode(answers), pathId);
        updatePreference(userId, answers.get("subject"));
        return current(userId);
    }

    public List<Map<String, Object>> history(long userId) { return paths.history(userId); }

    private Map<String, Object> previewView(String id, Map<String, Object> result) {
        Map<String, Object> view = new LinkedHashMap<>(result);
        view.put("previewId", id);
        return view;
    }

    public static Map<String, Object> validate(Map<String, Object> body, boolean complete) {
        if (body == null) throw new BusinessException(400, "请填写学习规划回答。");
        Map<String, Object> result = new LinkedHashMap<>();
        for (String key : List.of("subject", "background", "goal", "targetStage", "purpose", "notes")) {
            String value = Objects.toString(body.get(key), "").trim();
            if (value.length() > (key.equals("notes") ? 600 : 60)) throw new BusinessException(
                400,
                "学习规划回答过长。"
            );
            if (!value.isEmpty()) result.put(key, value);
        }
        Map<String, List<String>> allowed = Map.of(
            "background",
            List.of("none", "basics", "projects"),
            "goal",
            List.of("interest", "exam", "project", "job"),
            "targetStage",
            List.of("auto", "foundation", "intermediate", "advanced")
        );
        allowed.forEach((key, values) -> {
            if (
                result.containsKey(key) && !values.contains(result.get(key))
            ) throw new BusinessException(400, "请选择有效的学习规划选项。");
        });
        Object minutes = body.get("dailyMinutes");
        if (minutes != null && !String.valueOf(minutes).isBlank()) {
            int value;
            try {
                value = new java.math.BigDecimal(String.valueOf(minutes)).intValueExact();
            } catch (Exception error) {
                throw new BusinessException(400, "每天学习时间应为整数分钟。");
            }
            if (value < 1 || value > 480) throw new BusinessException(
                400,
                "每天学习时间应为1至480分钟。"
            );
            result.put("dailyMinutes", value);
        }
        if (body.get("knownTopics") instanceof List<?> topics) {
            if (topics.size() > 20) throw new BusinessException(400, "已学知识点最多选择20项。");
            List<String> safe = new ArrayList<>();
            for (Object topic : topics) {
                String value = Objects.toString(topic, "").trim();
                if (value.length() > 120) throw new BusinessException(400, "知识点名称过长。");
                if (!value.isEmpty()) safe.add(value);
            }
            result.put("knownTopics", safe);
        }
        if (complete) for (String key : List.of(
            "subject",
            "background",
            "goal",
            "targetStage",
            "dailyMinutes"
        ))
            if (!result.containsKey(key)) throw new BusinessException(
                400,
                "请完成学习规划问答。"
            );
        return result;
    }

    private int number(Object value) {
        return value instanceof Number ? ((Number) value).intValue() : 0;
    }

    private String encode(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (Exception error) {
            throw new BusinessException(500, "学习规划保存失败。");
        }
    }

    private Map<String, Object> decode(String value) {
        try {
            return mapper.readValue(value, new TypeReference<LinkedHashMap<String, Object>>() {});
        } catch (Exception error) {
            throw new BusinessException(500, "学习规划读取失败。");
        }
    }
}
