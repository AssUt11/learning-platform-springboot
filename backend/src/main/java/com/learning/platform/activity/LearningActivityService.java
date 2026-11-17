package com.learning.platform.activity;

import com.learning.platform.exception.BusinessException;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Records reported foreground activity, never seek position or inferred historical time. */
@Service
public class LearningActivityService {
    public static final ZoneId STUDY_ZONE = ZoneId.of("Asia/Shanghai");
    private static final Set<String> ACTIONS = Set.of("reading", "completed", "ended");
    private static final Set<String> LEGACY_ACTIONS = Set.of("heartbeat", "pause");
    private final JdbcTemplate jdbc;
    private final Clock clock;

    @Autowired
    public LearningActivityService(JdbcTemplate jdbc) {
        this(jdbc, Clock.system(STUDY_ZONE));
    }

    LearningActivityService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public static void validate(Integer activeSeconds, String eventId) {
        if (activeSeconds != null && (activeSeconds < 0 || activeSeconds > 60)) {
            throw new BusinessException(400, "单次活跃学习时长必须为 0 到 60 秒。");
        }
        if (eventId != null && !eventId.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")) {
            throw new BusinessException(400, "学习活动标识无效。");
        }
        if (activeSeconds != null && activeSeconds > 0 && eventId == null) {
            throw new BusinessException(400, "活跃学习时长需要唯一活动标识。");
        }
    }

    @Transactional
    public void record(long userId, long lessonId, String eventType, Integer activeSeconds, String eventId) {
        validate(activeSeconds, eventId);
        if (userId <= 0 || lessonId <= 0) throw new BusinessException(400, "学习活动所属账号或课时无效。");
        int seconds = activeSeconds == null ? 0 : activeSeconds;
        String type = eventType == null ? "" : eventType.trim().toLowerCase();
        // A hidden page, video reset or a paused player alone does not establish new study.
        if (seconds == 0 && !ACTIONS.contains(type) && !(activeSeconds == null && LEGACY_ACTIONS.contains(type))) return;
        if (type.length() > 24) throw new BusinessException(400, "学习活动类型无效。");
        String id = eventId == null ? UUID.randomUUID().toString() : eventId.toLowerCase();
        LocalDate today = LocalDate.now(clock.withZone(STUDY_ZONE));
        try {
            jdbc.update("insert into learning_activity_events(user_id,event_id,lesson_id,activity_date,active_seconds,event_type) values(?,?,?,?,?,?)",
                userId, id, lessonId, Date.valueOf(today), seconds, type);
        } catch (DuplicateKeyException duplicate) {
            List<Map<String, Object>> existing = jdbc.queryForList(
                "select lesson_id,active_seconds from learning_activity_events where user_id=? and event_id=?", userId, id);
            if (existing.isEmpty() || ((Number) existing.get(0).get("lesson_id")).longValue() != lessonId ||
                ((Number) existing.get(0).get("active_seconds")).intValue() != seconds) {
                throw new BusinessException(409, "该学习活动标识已用于另一条记录。");
            }
            return;
        }
        jdbc.update("insert into learning_activity_daily(user_id,lesson_id,activity_date,active_seconds,event_count) " +
            "values(?,?,?,?,1) on duplicate key update active_seconds=active_seconds+values(active_seconds)," +
            "event_count=event_count+1,updated_at=current_timestamp", userId, lessonId, Date.valueOf(today), seconds);
    }

    public LocalDate trackingStartedAt() {
        List<Timestamp> dates = jdbc.query("select started_at from learning_activity_metadata where track_key=?",
            (result, index) -> result.getTimestamp(1), "lesson-activity-v1");
        return dates.isEmpty() ? null : dates.get(0).toInstant().atZone(STUDY_ZONE).toLocalDate();
    }
}
