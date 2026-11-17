package com.learning.platform.activity;

import javax.annotation.PostConstruct;
import org.springframework.context.annotation.DependsOn;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Starts a new evidence ledger without attempting to reconstruct old activity. */
@Component
@DependsOn("schemaInitializer")
public class LearningActivitySchemaInitializer {
    private final JdbcTemplate jdbc;

    public LearningActivitySchemaInitializer(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PostConstruct
    public void initialize() {
        jdbc.execute("create table if not exists learning_activity_metadata (" +
            "track_key varchar(64) primary key,started_at timestamp not null default current_timestamp)");
        jdbc.execute("create table if not exists learning_activity_daily (" +
            "user_id bigint not null,lesson_id bigint not null,activity_date date not null," +
            "active_seconds bigint not null default 0,event_count bigint not null default 0," +
            "updated_at timestamp not null default current_timestamp," +
            "primary key(user_id,lesson_id,activity_date))");
        jdbc.execute("create table if not exists learning_activity_events (" +
            "user_id bigint not null,event_id varchar(36) not null,lesson_id bigint not null," +
            "activity_date date not null,active_seconds int not null,event_type varchar(24) not null," +
            "created_at timestamp not null default current_timestamp,primary key(user_id,event_id))");
        jdbc.update("insert into learning_activity_metadata(track_key) values(?) " +
            "on duplicate key update track_key=values(track_key)", "lesson-activity-v1");
    }
}
