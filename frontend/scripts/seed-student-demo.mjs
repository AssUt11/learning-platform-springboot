import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const batch = 'feature-demo-students-v2';
const profiles = [
  { key: 'advanced', label: '长期学习', name: '【演示】小陈·长期学习', days: 180, courses: 32, sessionsPerDay: 3, quizzes: 160, notes: 64, questions: 20, conversations: 24, plans: 6 },
  { key: 'weak', label: '短期学习', name: '【演示】小林·短期学习', days: 28, courses: 8, sessionsPerDay: 2, quizzes: 32, notes: 16, questions: 6, conversations: 8, plans: 2 }
];
const dayMs = 86400000;
const uuid = value => {
  const hex = crypto.createHash('sha256').update(value).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const sqlDate = value => new Date(value).toISOString().slice(0, 19).replace('T', ' ');

async function insert(db, table, fields, ignore = false) {
  const entries = Object.entries(fields);
  const keepExisting = ignore ? ` on duplicate key update ${entries[0][0]}=${entries[0][0]}` : '';
  const [result] = await db.query(
    `insert into ${table} (${entries.map(([key]) => key).join(',')}) values (?)${keepExisting}`,
    [entries.map(([, value]) => value)]
  );
  return result.insertId;
}

async function insertEvents(db, events) {
  for (let offset = 0; offset < events.length; offset += 500) {
    await db.query('insert into learning_activity_events(user_id,event_id,lesson_id,activity_date,active_seconds,event_type,created_at) values ?',
      [events.slice(offset, offset + 500)]);
  }
}

async function auditStudents(db, studentIds) {
  const [profiles] = await db.query(`select u.id,u.name,
    (select count(*) from learning_records r where r.student_id=u.id) courses,
    (select count(*) from lesson_progress p where p.user_id=u.id) lessons,
    (select sum(completed) from lesson_progress p where p.user_id=u.id) completedLessons,
    (select count(distinct activity_date) from learning_activity_daily d where d.user_id=u.id) activeDays,
    (select round(sum(active_seconds)/3600,2) from learning_activity_daily d where d.user_id=u.id) hours,
    (select count(*) from ai_practice_sessions q where q.user_id=u.id) quizzes,
    (select count(*) from course_notes n where n.student_id=u.id) notes,
    (select count(*) from ai_agent_conversation c where c.user_id=u.id) conversations
    from users u where u.id in (?) order by u.id desc`, [studentIds]);
  const [badDates] = await db.query("select id from lesson_progress where user_id in (?) and cast(last_studied_at as char) like '0000%'", [studentIds]);
  assert.equal(badDates.length, 0, '课时日期不符合现有数据库约束');
  const [badDaily] = await db.query(`select d.user_id,d.lesson_id,d.activity_date
    from learning_activity_daily d left join (
      select user_id,lesson_id,activity_date,sum(active_seconds) seconds,count(*) events
      from learning_activity_events where user_id in (?) group by user_id,lesson_id,activity_date
    ) e on e.user_id=d.user_id and e.lesson_id=d.lesson_id and e.activity_date=d.activity_date
    where d.user_id in (?) and (d.active_seconds<>coalesce(e.seconds,0) or d.event_count<>coalesce(e.events,0))`, [studentIds, studentIds]);
  assert.equal(badDaily.length, 0, '每日活跃汇总与事件明细不一致');
  const [quizzes] = await db.query("select questions_json,answers_json,score from ai_practice_sessions where user_id in (?) and model_code='预置长期与短期学习样例'", [studentIds]);
  let submitted = 0;
  let pending = 0;
  for (const quiz of quizzes) {
    if (quiz.answers_json == null) { pending += 1; continue; }
    const questions = JSON.parse(quiz.questions_json), answers = JSON.parse(quiz.answers_json);
    assert.equal(answers.length, questions.length);
    assert.equal(quiz.score, Math.round(100 * questions.filter((item, index) => item.answer === answers[index]).length / questions.length));
    submitted += 1;
  }
  return { profiles, activityLedgerMatched: true, submitted, pending };
}

function question(lesson, index) {
  const paragraphs = lesson.content.split(/\r?\n/).map(text => text.trim()).filter(text => text.length > 24 && !text.startsWith('#'));
  const reference = (paragraphs[index % paragraphs.length] || lesson.content.trim()).slice(0, 260);
  const correct = reference.slice(0, 120);
  const options = [correct, '只修改界面配色就能保证全部业务结果正确。', '无需检查输入、边界条件或运行结果。', '任何场景都可以忽略数据和对象的独立性。'];
  const rotation = index % options.length;
  return {
    stem: `【预置演示题】关于“${lesson.title}”，哪项表述符合本课讲义？`,
    options: [...options.slice(rotation), ...options.slice(0, rotation)],
    answer: (options.length - rotation) % options.length,
    explanation: `【预置功能演示样例】本题依据已发布讲义。对应原文为“${reference}”。请结合课时案例核对适用条件。`,
    reference, sourceLessonId: lesson.id, sourceLessonTitle: lesson.title, knowledgePoints: [lesson.title]
  };
}

async function loadCourses(db, manifest) {
  const [rows] = await db.query(`
    select r.id,r.title,r.subject,r.teacher_id teacherId,date_format(r.created_at,'%Y-%m-%d %H:%i:%s') createdAt,
      coalesce(cat.name,r.subject) categoryName,coalesce(d.name,r.subject) directionName,
      coalesce(s.stage_code,'foundation') stage,l.id lessonId,l.title lessonTitle,
      l.chapter_id chapterId,l.duration_seconds duration,l.lesson_type lessonType,
      coalesce((select a.content_text from lesson_assets a where a.lesson_id=l.id and a.status=1
        and a.transcoding_status='ready' and length(trim(coalesce(a.content_text,'')))>0
        order by (a.asset_type=l.lesson_type) desc,a.id limit 1),'') content
    from resources r join courses c on c.legacy_resource_id=r.id
    join course_chapters ch on ch.course_id=c.id and ch.status='published'
    join course_lessons l on l.chapter_id=ch.id and l.status='published'
    left join categories cat on cat.id=r.category_id left join directions d on d.id=r.direction_id
    left join course_learning_stages s on s.resource_id=r.id
    where r.status=1 and r.review_status='approved' and r.lifecycle_status='active'
      and exists(select 1 from lesson_assets a where a.lesson_id=l.id and a.status=1 and a.transcoding_status='ready' and a.asset_type=l.lesson_type)
    order by r.id,ch.sort_order,ch.id,l.sort_order,l.id`);
  const courses = new Map();
  for (const row of rows) {
    if (!courses.has(row.id)) courses.set(row.id, { ...row, createdAt: row.createdAt.replace(' ', 'T') + 'Z', lessons: [] });
    courses.get(row.id).lessons.push({ id: row.lessonId, title: row.lessonTitle, chapterId: row.chapterId, duration: row.duration, type: row.lessonType, content: row.content, courseId: row.id });
  }
  const demoIds = manifest.courses.filter(course => course.published).map(course => course.id);
  const directions = ['Java', '数据库', 'Python', '前端开发', 'Linux', 'Docker', 'Kubernetes', '软件测试', 'C#', 'Spark', '数据仓库'];
  const rank = course => demoIds.includes(course.id) ? demoIds.indexOf(course.id) : 10 + (directions.indexOf(course.directionName) < 0 ? 100 : directions.indexOf(course.directionName));
  return [...courses.values()].sort((left, right) => rank(left) - rank(right) || left.id - right.id);
}

async function seedProfile(db, manifest, profile, catalog, now, anchor) {
  const account = manifest.accounts[profile.key];
  assert(account?.id && account.role === 'student');
  const [users] = await db.query("select id,email from users where id=? and email=? and role='student' for update", [account.id, account.email]);
  assert.equal(users.length, 1, '演示账号与本机清单不一致');
  const marker = `${batch}-${profile.key}-${account.id}-${profile.plans}`;
  const [[existing]] = await db.query('select id from student_learning_paths where path_id=? and user_id=?', [marker, account.id]);
  if (existing) return { userId: account.id, label: profile.label, alreadyPrepared: true };
  const selected = catalog.slice(0, profile.courses);
  const byCourse = new Map(selected.map(course => [course.id, course]));
  const start = anchor - profile.days * dayMs;
  await db.query('update users set name=?,created_at=least(created_at,?) where id=? and email=?', [profile.name, sqlDate(start - dayMs), account.id, account.email]);
  for (const subject of [...new Set(selected.map(course => course.subject))].slice(0, profile.key === 'advanced' ? 8 : 3)) {
    await insert(db, 'student_preferences', { student_id: account.id, subject }, true);
  }
  for (const [courseIndex, course] of selected.entries()) {
    const fractions = profile.key === 'advanced' ? [1, .78, .42, .18, 0, 1] : [1, .65, .35, 0];
    const fraction = fractions[courseIndex % fractions.length];
    const completed = Math.floor(course.lessons.length * fraction);
    const studied = Math.max(start, Date.parse(course.createdAt));
    for (const [index, lesson] of course.lessons.entries()) {
      const progress = index < completed ? 100 : index === completed && fraction > 0 && fraction < 1 ? 45 : 0;
      const last = Math.min(now.getTime() - dayMs, studied + (index + 1) * dayMs);
      await insert(db, 'lesson_progress', {
        user_id: account.id, lesson_id: lesson.id, last_position_seconds: Math.floor(lesson.duration * progress / 100),
        duration_seconds: lesson.duration, progress_percent: progress, completed: progress === 100 ? 1 : 0,
        last_studied_at: sqlDate(last), created_at: sqlDate(Math.min(studied, last))
      }, true);
    }
  }
  const [progressRows] = await db.query('select lesson_id,progress_percent,completed from lesson_progress where user_id=?', [account.id]);
  const progress = new Map(progressRows.map(row => [row.lesson_id, row]));
  const practiced = selected.flatMap(course => course.lessons.filter(lesson => progress.get(lesson.id)?.progress_percent > 0));
  const [oldEvents] = await db.query('select event_id from learning_activity_events where user_id=?', [account.id]);
  const knownEvents = new Set(oldEvents.map(row => row.event_id));
  const events = [];
  let activeDays = 0;
  for (let age = profile.days; age >= 1; age -= 1) {
    if (age % 7 === 0 || (profile.key === 'advanced' && age >= 90 && age <= 96)) continue;
    const date = new Date(anchor - age * dayMs + 8 * 3600000).toISOString().slice(0, 10);
    const available = practiced.filter(lesson => byCourse.get(lesson.courseId).createdAt.slice(0, 10) <= date);
    if (!available.length) continue;
    activeDays += 1;
    for (let session = 0; session < Math.min(profile.sessionsPerDay, available.length); session += 1) {
      const lesson = available[(age * 7 + session) % available.length];
      const seconds = (profile.key === 'advanced' ? 12 + age % 12 : 10 + age % 8) * 60;
      let newEvents = 0;
      const at = new Date(`${date}T${String(9 + session * 3).padStart(2, '0')}:00:00+08:00`).getTime();
      for (let segment = 0; segment < seconds / 60; segment += 1) {
        const eventId = uuid(`${batch}/${account.id}/${date}/${session}/${segment}`);
        if (knownEvents.has(eventId)) continue;
        knownEvents.add(eventId);
        events.push([account.id, eventId, lesson.id, date, 60, 'heartbeat', sqlDate(at + segment * 60000)]);
        newEvents += 1;
      }
      if (newEvents) await db.query(`insert into learning_activity_daily(user_id,lesson_id,activity_date,active_seconds,event_count,updated_at)
        values(?,?,?,?,?,?) on duplicate key update active_seconds=active_seconds+values(active_seconds),event_count=event_count+values(event_count),updated_at=greatest(updated_at,values(updated_at))`,
        [account.id, lesson.id, date, newEvents * 60, newEvents, sqlDate(at + seconds * 1000)]);
      await db.query('update lesson_progress set last_studied_at=greatest(coalesce(last_studied_at,?),?) where user_id=? and lesson_id=?',
        [sqlDate(at), sqlDate(at), account.id, lesson.id]);
    }
  }
  await insertEvents(db, events);
  const textLessons = practiced.filter(lesson => lesson.content.trim());
  assert(textLessons.length > 5, '需要有讲义依据的已学习课时');
  for (let index = 0; index < profile.quizzes; index += 1) {
    const age = Math.max(1, Math.floor(profile.days * (1 - index / profile.quizzes)));
    const created = anchor - age * dayMs + 10 * 3600000;
    const eligible = textLessons.filter(lesson => Date.parse(byCourse.get(lesson.courseId).createdAt) <= created);
    const lesson = eligible[index % eligible.length];
    assert(lesson, '测验日期需要对应可用课程');
    const course = byCourse.get(lesson.courseId);
    const finished = course.lessons.every(item => progress.get(item.id)?.completed);
    const scope = index % 5 === 0 && finished ? 'course' : index % 7 === 0 ? 'smart' : 'lesson';
    const questions = Array.from({ length: scope === 'course' ? 12 : 6 }, (_, questionIndex) => question(
      scope === 'course' ? course.lessons.filter(item => item.content.trim())[questionIndex % course.lessons.filter(item => item.content.trim()).length] : lesson,
      index + questionIndex
    ));
    const correct = Math.round(questions.length * [.35, .5, .85, 1, .65, 1][index % 6]);
    const answers = questions.map((item, position) => position < correct ? item.answer : (item.answer + 1) % 4);
    const pending = index >= profile.quizzes - 2;
    await insert(db, 'ai_practice_sessions', {
      quiz_id: uuid(`${batch}/${account.id}/quiz/${index}`), user_id: account.id, course_id: course.id, lesson_id: lesson.id,
      difficulty: ['基础', '巩固', '进阶'][index % 3], practice_scope: scope,
      assessment_mode: index % 2 ? 'adaptive' : 'balanced', questions_json: JSON.stringify(questions),
      answers_json: pending ? null : JSON.stringify(answers), score: pending ? null : Math.round(100 * correct / questions.length),
      provider_code: 'demo-seed', model_code: '预置长期与短期学习样例', created_at: sqlDate(created),
      submitted_at: pending ? null : sqlDate(created + questions.length * 45000)
    }, true);
  }
  for (const course of selected) {
    const [[activity]] = await db.query(`select coalesce(sum(d.active_seconds),0) seconds,max(d.updated_at) latest
      from learning_activity_daily d join course_lessons l on l.id=d.lesson_id join course_chapters ch on ch.id=l.chapter_id
      join courses c on c.id=ch.course_id where d.user_id=? and c.legacy_resource_id=?`, [account.id, course.id]);
    const [[score]] = await db.query('select round(avg(score)) score from ai_practice_sessions where user_id=? and course_id=? and submitted_at is not null', [account.id, course.id]);
    const percent = Math.round(course.lessons.reduce((sum, lesson) => sum + Number(progress.get(lesson.id)?.progress_percent || 0), 0) / course.lessons.length);
    await db.query(`insert into learning_records(student_id,resource_id,record_key,subject,progress,duration_seconds,score,created_at)
      values(?,?,?,?,?,?,?,?) on duplicate key update progress=values(progress),duration_seconds=greatest(duration_seconds,values(duration_seconds)),score=values(score),created_at=greatest(created_at,values(created_at))`,
      [account.id, course.id, `resource:${course.id}`, course.subject, percent, Number(activity.seconds), score.score, activity.latest || sqlDate(now)]);
    await insert(db, 'resource_favorites', { student_id: account.id, resource_id: course.id, created_at: sqlDate(now) }, true);
  }
  for (let index = 0; index < profile.notes; index += 1) {
    const lesson = textLessons[index % textLessons.length];
    await insert(db, 'course_notes', { resource_id: lesson.courseId, student_id: account.id, lesson_title: lesson.title,
      content: `【${profile.label}演示笔记 ${index + 1}】\n课时依据\n${question(lesson, index).reference}\n学习反思\n先复述概念，再独立举例并检查边界条件。下次复习时核对易混淆点。`,
      created_at: sqlDate(Math.max(anchor - (1 + index % profile.days) * dayMs, Date.parse(byCourse.get(lesson.courseId).createdAt))), updated_at: sqlDate(now) });
  }
  const demoCourses = selected.filter(course => course.teacherId === manifest.accounts.teacher.id);
  for (let index = 0; index < profile.questions; index += 1) {
    const course = demoCourses[index % demoCourses.length];
    const lesson = course.lessons[index % course.lessons.length];
    const answered = index % 3 !== 0;
    const questionId = await insert(db, 'course_questions', { resource_id: course.id, student_id: account.id,
      content: `【${profile.label}演示提问 ${index + 1}】学习“${lesson.title}”时，怎样用独立案例验证概念，并区分常见的边界条件？`, answer_count: answered ? 1 : 0 });
    if (answered) await insert(db, 'course_feedback_replies', { target_type: 'question', target_id: questionId, teacher_id: manifest.accounts.teacher.id,
      content: '【预置演示教师回复】先写出输入、预期结果和适用条件，再逐项对照讲义验证。将失败案例保存在笔记中，复习后重新自测。' });
  }
  for (let index = 0; index < profile.conversations; index += 1) {
    const lesson = textLessons[index % textLessons.length];
    const created = Math.max(anchor - (1 + index % profile.days) * dayMs, Date.parse(byCourse.get(lesson.courseId).createdAt));
    const conversationId = await insert(db, 'ai_agent_conversation', { user_id: account.id, title: `【${profile.label}演示】${lesson.title}`.slice(0, 150), created_at: sqlDate(created), updated_at: sqlDate(created + 600000) });
    for (let turn = 0; turn < (profile.key === 'advanced' ? 3 : 2); turn += 1) {
      const requestId = uuid(`${batch}/${account.id}/chat/${index}/${turn}`);
      const timestamp = sqlDate(created + turn * 120000);
      await insert(db, 'ai_agent_message', { conversation_id: conversationId, role: 'user', request_id: requestId, status: 'completed',
        content: `【预置演示问题】请结合“${lesson.title}”，${['解释核心概念并给出例子', '指出容易混淆的条件', '给出复习和自测安排'][turn]}。`, created_at: timestamp });
      await insert(db, 'ai_agent_message', { conversation_id: conversationId, role: 'assistant', request_id: requestId, status: 'completed',
        content: `【预置功能演示回复，非实时 AI 生成】讲义中的依据为“${question(lesson, turn).reference}”。请先独立复述，再用一个正常案例和一个边界案例检查理解，最后记录自测错因。`,
        provider_code: 'demo-seed', model_code: '预置长期与短期学习样例', created_at: timestamp });
    }
  }
  const planIds = [];
  for (let index = 1; index <= profile.plans; index += 1) {
    const pathId = `${batch}-${profile.key}-${account.id}-${index}`;
    const count = Math.max(3, Math.ceil(selected.length * index / profile.plans));
    const nodes = selected.slice(0, count).map((course, position) => ({
      id: `demo-course-${course.id}`, order: position + 1, courseId: course.id, title: course.title, subject: course.subject,
      stage: course.stage, estimatedMinutes: Math.ceil(course.lessons.reduce((sum, lesson) => sum + lesson.duration, 0) / 60),
      goal: '掌握课程对应的知识概念，并通过课时练习检查理解。', completionCriteria: '完成课时学习、自测与错题复习。',
      reason: `【${profile.label}预置演示计划】展示课程、知识点与先修关系。`
    }));
    const created = index === profile.plans ? now.getTime() - 5000 : anchor - Math.round(profile.days * (1 - index / profile.plans)) * dayMs;
    const snapshot = { pathId, title: `【${profile.label}预置路径】Java 与软件开发学习计划`, available: true,
      createdAt: new Date(created).toISOString(), graphUsed: false, nodes,
      links: nodes.slice(1).map((node, position) => ({ source: nodes[position].id, target: node.id })),
      analysis: '【预置演示样例】用于测试学习历史、知识图谱、进度分析与计划切换，未调用模型生成。', evidence: [], demoHistoryDays: profile.days };
    await insert(db, 'student_learning_paths', { path_id: pathId, user_id: account.id, snapshot_json: JSON.stringify(snapshot), neo4j_synced: 0, created_at: sqlDate(created) });
    planIds.push(pathId);
  }
  const answers = { subject: 'Java', background: profile.key === 'advanced' ? 'projects' : 'basics', goal: 'project',
    targetStage: profile.key === 'advanced' ? 'advanced' : 'intermediate', dailyMinutes: profile.key === 'advanced' ? 60 : 30,
    knownTopics: profile.key === 'advanced' ? ['Java基础', '对象与引用', 'SQL查询', '接口与集合'] : ['Java基础'],
    notes: `【${profile.label}演示档案】包含 ${profile.days} 天的模拟学习窗口与多种学习状态。` };
  await db.query(`insert into student_learning_profiles(user_id,answers_json,status,active_path_id) values(?,?,'completed',?)
    on duplicate key update answers_json=values(answers_json),status='completed',active_path_id=values(active_path_id),version=version+1`,
    [account.id, JSON.stringify(answers), marker]);
  return { userId: account.id, label: profile.label, days: profile.days, courses: selected.length,
    lessons: selected.reduce((sum, course) => sum + course.lessons.length, 0), activeDays, activityEvents: events.length,
    quizzes: profile.quizzes, notes: profile.notes, conversations: profile.conversations, planIds };
}

export async function seedStudentDemo(db, manifest, { apply, root }) {
  assert.equal(manifest.namespace, 'feature-demo-v1');
  assert.equal(manifest.datasetCreated, true);
  await db.query("set time_zone='+00:00'");
  const catalog = await loadCourses(db, manifest);
  assert(catalog.length >= 32, '完整演示需要至少 32 门已发布课程');
  if (!apply) {
    console.log(JSON.stringify({ mode: 'dry-run', profiles: profiles.map(({ key, label, days, courses, quizzes, notes }) => ({ key, label, days, courses, quizzes, notes })) }, null, 2));
    return;
  }
  let transaction = false;
  let locked = false;
  try {
    const [[lock]] = await db.query('select get_lock(?,5) acquired', [batch]);
    assert.equal(lock.acquired, 1, '另一项演示数据更新正在运行');
    locked = true;
    await db.beginTransaction();
    transaction = true;
    const studentIds = profiles.map(profile => manifest.accounts[profile.key].id);
    const protectedQueries = [
      ['users', 'select * from users where id not in (?)'],
      ['resources', 'select * from resources'],
      ['lesson_progress', 'select * from lesson_progress where user_id not in (?)'],
      ['learning_records', 'select * from learning_records where student_id not in (?)'],
      ['practice', 'select * from ai_practice_sessions where user_id not in (?)'],
      ['activity', 'select * from learning_activity_daily where user_id not in (?)'],
      ['paths', 'select * from student_learning_paths where user_id not in (?)'],
      ['profiles', 'select * from student_learning_profiles where user_id not in (?)']
    ];
    const fingerprint = async () => {
      const result = {};
      for (const [name, query] of protectedQueries) {
        const [rows] = await db.query(query, query.includes('?') ? [studentIds] : []);
        result[name] = crypto.createHash('sha256').update(JSON.stringify(rows.map(row => JSON.stringify(row)).sort())).digest('hex');
      }
      return result;
    };
    const baseline = await fingerprint();
    const [beforeUsers] = await db.query('select id,name,email,created_at from users where id in (?)', [studentIds]);
    const [beforeProgress] = await db.query('select * from lesson_progress where user_id in (?)', [studentIds]);
    const [beforeRecords] = await db.query('select * from learning_records where student_id in (?)', [studentIds]);
    const [beforeProfiles] = await db.query('select * from student_learning_profiles where user_id in (?)', [studentIds]);
    await fs.writeFile(path.join(root, `.runtime/student-demo-before-${Date.now()}.json`), JSON.stringify({ users: beforeUsers, progress: beforeProgress, records: beforeRecords, profiles: beforeProfiles, baseline }, null, 2));
    const now = new Date();
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now);
    const anchor = Date.parse(`${date}T00:00:00+08:00`);
    const results = [];
    for (const profile of profiles) results.push(await seedProfile(db, manifest, profile, catalog, now, anchor));
    assert.deepEqual(await fingerprint(), baseline, '非目标账号或课程记录发生了变化');
    const audit = await auditStudents(db, studentIds);
    await db.commit();
    transaction = false;
    for (const profile of profiles) manifest.accounts[profile.key].name = profile.name;
    manifest.studentDemoVersion = batch;
    await fs.writeFile(path.join(root, '.runtime/feature-demo-manifest.json'), JSON.stringify(manifest, null, 2));
    const report = { batch, updatedAt: now.toISOString(), profiles: results };
    if (results.some(result => !result.alreadyPrepared)) {
      await fs.writeFile(path.join(root, '.runtime/student-demo-history-summary.json'), JSON.stringify(report, null, 2));
    }
    await fs.writeFile(path.join(root, '.runtime/student-demo-history-audit.json'), JSON.stringify(audit, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (transaction) await db.rollback();
    if (locked) await db.query('select release_lock(?)', [batch]);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const manifest = JSON.parse(await fs.readFile(path.join(root, '.runtime/feature-demo-manifest.json'), 'utf8'));
  const application = await fs.readFile(path.join(root, 'backend/src/main/resources/application.yml'), 'utf8');
  const setting = (name, fallback = '') => process.env[name] ?? new RegExp('\\$\\{' + name + ':([^}]*)\\}').exec(application)?.[1] ?? fallback;
  const url = new URL(setting('DB_URL').replace(/^jdbc:/, ''));
  assert(['127.0.0.1', 'localhost'].includes(url.hostname), '演示数据更新只面向本机数据库');
  const db = await mysql.createConnection({ host: url.hostname, port: Number(url.port || 3306), database: process.env.DEMO_DATABASE || url.pathname.slice(1),
    user: setting('DB_USERNAME', 'root'), password: setting('DB_PASSWORD'), charset: 'utf8mb4', dateStrings: true, timezone: 'Z' });
  try {
    await db.query("set time_zone='+00:00'");
    await seedStudentDemo(db, manifest, { apply: process.argv.includes('--apply'), root });
  } finally { await db.end(); }
}
