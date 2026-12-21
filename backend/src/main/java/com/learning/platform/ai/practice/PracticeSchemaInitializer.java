package com.learning.platform.ai.practice;

import javax.annotation.PostConstruct;
import org.springframework.context.annotation.DependsOn;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** 练习独立存储，不把答题成绩当作视频进度，也不改写教师课程内容。 */
@Component
@DependsOn("schemaInitializer")
public class PracticeSchemaInitializer {

    private final JdbcTemplate jdbc;

    public PracticeSchemaInitializer(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PostConstruct
    public void initialize() {
        jdbc.execute(
            """
            create table if not exists ai_practice_sessions (
              id bigint primary key auto_increment,
              quiz_id varchar(36) not null unique,
              user_id bigint not null,
              course_id bigint not null,
              lesson_id bigint not null,
              difficulty varchar(20) not null,
              practice_scope varchar(20) not null default 'lesson',
              assessment_chapter_id bigint null,
              assessment_mode varchar(20) not null default 'adaptive',
              questions_json mediumtext not null,
              answers_json text null,
              score int null,
              provider_code varchar(40) not null,
              model_code varchar(160) not null,
              created_at timestamp(3) not null default current_timestamp(3),
              submitted_at timestamp(3) null,
              index idx_practice_user_lesson(user_id,lesson_id,id),
              constraint fk_practice_user foreign key(user_id) references users(id) on delete cascade,
              constraint fk_practice_course foreign key(course_id) references resources(id) on delete restrict,
              constraint fk_practice_lesson foreign key(lesson_id) references course_lessons(id) on delete restrict
            ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci
            """
        );
        Integer scopeColumn = jdbc.queryForObject(
            "select count(*) from information_schema.columns where table_schema=database() and table_name='ai_practice_sessions' and column_name='practice_scope'",
            Integer.class
        );
        if (scopeColumn == null || scopeColumn == 0) jdbc.execute(
            "alter table ai_practice_sessions add column practice_scope varchar(20) not null default 'lesson', add index idx_practice_course_scope(user_id,course_id,practice_scope,id)"
        );
        ensureColumn(jdbc, "ai_practice_sessions", "assessment_chapter_id", "bigint null");
        ensureColumn(jdbc, "ai_practice_sessions", "assessment_mode", "varchar(20) not null default 'adaptive'");
        ensureColumn(jdbc, "ai_practice_sessions", "source_quiz_id", "varchar(36) null");
    }

    static void ensureColumn(JdbcTemplate jdbc, String table, String name, String declaration) {
        Boolean exists = jdbc.execute((org.springframework.jdbc.core.ConnectionCallback<Boolean>) connection -> {
            try (var columns = connection.getMetaData().getColumns(connection.getCatalog(), null, table, name)) {
                return columns.next();
            }
        });
        if (!Boolean.TRUE.equals(exists)) jdbc.execute("alter table " + table + " add column " + name + " " + declaration);
    }
}
