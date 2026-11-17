package com.learning.platform.activity;

import static org.junit.jupiter.api.Assertions.*;

import com.learning.platform.exception.BusinessException;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class LearningActivityServiceTest {
    private JdbcTemplate jdbc;
    private LearningActivityService service;
    private LearningActivitySchemaInitializer schema;
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-13T17:05:00Z"), ZoneOffset.UTC);
    private final String event = "c221210b-35d2-4f72-89be-e461bf391e21";

    @BeforeEach
    void setup() {
        JdbcDataSource data = new JdbcDataSource();
        data.setURL("jdbc:h2:mem:activity-" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(data);
        schema = new LearningActivitySchemaInitializer(jdbc);
        schema.initialize();
        service = new LearningActivityService(jdbc, clock);
    }

    @Test
    void recordsShanghaiActivityDatesAndSumsMeasuredTimeNotMediaPosition() {
        service.record(4, 11, "heartbeat", 12, event);
        service.record(4, 11, "reading", 7, UUID.randomUUID().toString());
        assertEquals(19L, jdbc.queryForObject("select active_seconds from learning_activity_daily", Long.class));
        assertEquals(2L, jdbc.queryForObject("select event_count from learning_activity_daily", Long.class));
        assertEquals(Date.valueOf("2026-11-14"), jdbc.queryForObject("select activity_date from learning_activity_daily", Date.class));
    }

    @Test
    void retriesIncludingNextDayCannotDoubleCountOrMoveTheOriginalEvidence() {
        service.record(4, 11, "heartbeat", 12, event);
        new LearningActivityService(jdbc, Clock.fixed(Instant.parse("2026-11-15T17:05:00Z"), ZoneOffset.UTC))
            .record(4, 11, "pause", 12, event);
        assertEquals(12L, jdbc.queryForObject("select sum(active_seconds) from learning_activity_daily", Long.class));
        assertEquals(1L, jdbc.queryForObject("select sum(event_count) from learning_activity_daily", Long.class));
        assertEquals(1, jdbc.queryForObject("select count(*) from learning_activity_daily", Integer.class));
    }

    @Test
    void eventIdsAreScopedToAccountButCannotBeReusedForAnotherLesson() {
        service.record(4, 11, "heartbeat", 12, event);
        service.record(5, 11, "heartbeat", 12, event);
        assertThrows(BusinessException.class, () -> service.record(4, 12, "heartbeat", 12, event));
        assertEquals(2, jdbc.queryForObject("select count(*) from learning_activity_daily", Integer.class));
    }

    @Test
    void explicitActivityCanRecordADayWithoutInventingDuration() {
        service.record(4, 11, "completed", 0, event);
        service.record(4, 12, "reading", null, null);
        assertEquals(0L, jdbc.queryForObject("select sum(active_seconds) from learning_activity_daily", Long.class));
        assertEquals(2L, jdbc.queryForObject("select sum(event_count) from learning_activity_daily", Long.class));
    }

    @Test
    void pausedOrHiddenPageWithNoMeasuredTimeDoesNotCreateActivity() {
        service.record(4, 11, "pause", 0, event);
        service.record(4, 11, "pagehide", 0, UUID.randomUUID().toString());
        assertEquals(0, jdbc.queryForObject("select count(*) from learning_activity_daily", Integer.class));
    }

    @Test
    void rejectsUnboundedOrUnidentifiableDurationsBeforeWritingAnyEvidence() {
        assertThrows(BusinessException.class, () -> service.record(4, 11, "heartbeat", -1, event));
        assertThrows(BusinessException.class, () -> service.record(4, 11, "heartbeat", 61, event));
        assertThrows(BusinessException.class, () -> service.record(4, 11, "heartbeat", 12, null));
        assertThrows(BusinessException.class, () -> service.record(4, 11, "reading", 0, "not-an-event"));
        assertEquals(0, jdbc.queryForObject("select count(*) from learning_activity_events", Integer.class));
    }

    @Test
    void initializingAgainKeepsTheOriginalCoverageStartAndDoesNotBackfill() {
        Timestamp first = jdbc.queryForObject("select started_at from learning_activity_metadata", Timestamp.class);
        schema.initialize();
        assertEquals(first, jdbc.queryForObject("select started_at from learning_activity_metadata", Timestamp.class));
        assertNotNull(service.trackingStartedAt());
        assertEquals(0, jdbc.queryForObject("select count(*) from learning_activity_daily", Integer.class));
    }
}
